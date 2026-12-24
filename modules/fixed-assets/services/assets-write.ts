import { and, eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  addMoney, compareMoney, isZeroMoney, monthlyDepreciation, monthsBetween, periodLabel, subMoney,
  type FaAsset, type faAssetInput, type faAssetUpdate, type FaCategory,
} from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { glCostCentersRef as cc, ptyPartiesRef as p } from '../refs.js'
import { faAssets as a } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { assetRow, getAsset } from './assets-read.js'
import { categories, custodians, locations } from './catalogs.js'
import { ACCOUNT_FIELDS, assertAccounts, uniqueCode } from './common.js'
import { basisOf, postedByAsset, progressOf, serviceDateOf, type AssetRow, type Progress } from './progress.js'

type Create = z.output<typeof faAssetInput>
type Update = z.output<typeof faAssetUpdate>
const bad = (message: string, code: string) => new RuleError(message, 400, code)

function assertReferences(ctx: Ctx, v: Update, before: AssetRow | null): void {
  categories.assertUsable(ctx, v.categoryId, before?.categoryId)
  locations.assertUsable(ctx, v.locationId, before?.locationId)
  custodians.assertUsable(ctx, v.custodianId, before?.custodianId)
  assertAccounts(ctx, v, before)
  if (v.costCenterId && v.costCenterId !== before?.costCenterId) {
    const row = ctx.db.select().from(cc).where(and(eq(cc.id, v.costCenterId), eq(cc.empresaId, ctx.empresaId))).get()
    if (!row?.isActive) throw bad('El centro de costo contable no existe o está inactivo.', 'cost_center_invalid')
  }
  if (v.supplierId && v.supplierId !== before?.supplierId) {
    const row = ctx.db.select({ id: p.id }).from(p).where(and(eq(p.id, v.supplierId), eq(p.empresaId, ctx.empresaId))).get()
    if (!row) throw bad('El proveedor no existe.', 'supplier_invalid')
  }
}

// The values that decide the depreciation, checked together.
type Figures = Pick<AssetRow, 'acquisitionCost' | 'salvageValue' | 'isDepreciable' | 'usefulLifeMonths'
  | 'acquisitionDate' | 'inServiceDate' | 'openingAccumulated' | 'openingInstallments' | 'openingPeriod'>

function assertFigures(f: Figures): void {
  if (compareMoney(f.salvageValue, f.acquisitionCost) >= 0) {
    throw bad('El valor residual debe ser menor que el valor de la compra.', 'salvage_invalid')
  }
  if (f.isDepreciable && !f.usefulLifeMonths) throw bad('Escriba los años de vida útil del activo.', 'life_required')
  if (f.inServiceDate && f.inServiceDate < f.acquisitionDate) {
    throw bad('La puesta en servicio no puede ser anterior a la compra.', 'service_date_invalid')
  }
  if (isZeroMoney(f.openingAccumulated)) {
    if (f.openingPeriod || f.openingInstallments) throw bad('Escriba la depreciación acumulada anterior o deje vacíos su mes y sus cuotas.', 'opening_invalid')
    return
  }
  if (!f.isDepreciable) throw bad('Un activo no depreciable no lleva depreciación acumulada anterior.', 'opening_invalid')
  if (!f.openingPeriod) throw bad('Indique hasta qué mes llega la depreciación acumulada anterior.', 'opening_period_required')
  if (monthsBetween(serviceDateOf(f).slice(0, 7), f.openingPeriod) < 0) {
    throw bad('La depreciación acumulada anterior termina antes de que el activo empiece a depreciarse.', 'opening_period_invalid')
  }
  if (compareMoney(f.openingAccumulated, subMoney(f.acquisitionCost, f.salvageValue)) > 0) {
    throw bad('La depreciación acumulada anterior es mayor que el valor a depreciar.', 'opening_too_high')
  }
  if (f.openingInstallments < 1 || f.openingInstallments > f.usefulLifeMonths!) {
    throw bad('Las cuotas ya aplicadas deben estar entre 1 y las cuotas de la vida útil.', 'opening_installments_invalid')
  }
}

// Installments covered by the opening balance: as typed, else the months up to it.
function openingInstallments(f: Omit<Figures, 'openingInstallments'>, typed: number | null | undefined): number {
  if (typed != null) return typed
  if (!f.openingPeriod || isZeroMoney(f.openingAccumulated)) return 0
  const elapsed = monthsBetween(serviceDateOf(f).slice(0, 7), f.openingPeriod) + 1
  return Math.min(Math.max(elapsed, 1), f.usefulLifeMonths ?? 1)
}

const accountsFrom = (input: Create, category: FaCategory) =>
  Object.fromEntries(ACCOUNT_FIELDS.map(([key]) => [key, input[key] ?? category[key]]))

export function createAsset(ctx: Ctx, input: Create): FaAsset {
  const category = categories.find(ctx, input.categoryId)
  assertReferences(ctx, input, null)
  const figures = {
    ...input, inServiceDate: input.inServiceDate ?? null, openingPeriod: input.openingPeriod ?? null,
    usefulLifeMonths: input.isDepreciable ? input.usefulLifeMonths ?? category!.defaultLifeMonths : null,
  }
  const opening = openingInstallments(figures, input.openingInstallments)
  assertFigures({ ...figures, openingInstallments: opening })
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    uniqueCode('un activo', input.code, () => {
      tx.db.insert(a).values({
        ...figures, ...accountsFrom(input, category!), id, empresaId: tx.empresaId,
        openingInstallments: opening, anchorAccumulated: input.openingAccumulated, anchorInstallments: opening,
        createdAt: now, updatedAt: now,
      }).run()
    })
    auditIn(tx, 'crear', 'activo', id, input)
  })
  return getAsset(ctx, id)
}

const changed = <K extends keyof AssetRow>(before: AssetRow, after: AssetRow, keys: K[]) => keys.some((k) => before[k] !== after[k])

// Rules for an asset that already has posted depreciation. Returns the new anchor
// when the monthly amount must be computed again (P24: over what is left).
function assertPostedChange(before: AssetRow, after: AssetRow, prog: Progress, confirmed: boolean | undefined) {
  if (changed(before, after, ['openingAccumulated', 'openingInstallments', 'openingPeriod'])) {
    throw new RuleError('El activo ya tiene depreciaciones generadas: la acumulada anterior no se puede cambiar.', 409, 'opening_locked')
  }
  if (changed(before, after, ['acquisitionDate', 'inServiceDate']) && serviceDateOf(after).slice(0, 7) > prog.firstPeriod!) {
    throw new RuleError(`El activo se deprecia desde ${periodLabel(prog.firstPeriod!)}: la fecha no puede ser posterior.`, 409, 'date_locked')
  }
  if (!changed(before, after, ['acquisitionCost', 'salvageValue', 'usefulLifeMonths']) || !after.isDepreciable) return null
  if (compareMoney(subMoney(after.acquisitionCost, after.salvageValue), prog.accumulated) < 0) {
    throw new RuleError(`El valor a depreciar no puede ser menor que lo ya depreciado (${prog.accumulated}).`, 409, 'below_accumulated')
  }
  if (after.usefulLifeMonths! <= prog.installments && compareMoney(subMoney(after.acquisitionCost, after.salvageValue), prog.accumulated) > 0) {
    throw new RuleError(`El activo ya lleva ${prog.installments} cuotas: la vida útil debe ser mayor.`, 409, 'life_too_short')
  }
  const anchor = { anchorAccumulated: prog.accumulated, anchorInstallments: prog.installments }
  if (!confirmed) {
    const monthly = monthlyDepreciation(basisOf({ ...after, ...anchor }))
    throw new RuleError(
      `El activo ya tiene ${prog.installments} cuotas aplicadas. Lo pendiente se repartirá en las cuotas que faltan: la cuota mensual pasa a ${monthly}. Los meses ya generados no cambian.`,
      409, 'recalc_confirm',
    )
  }
  return anchor
}

export function updateAsset(ctx: Ctx, id: string, input: Update): FaAsset {
  const { confirmRecalc, ...raw } = input
  const { openingInstallments: typed, ...fields } = raw
  inTx(ctx, (tx) => {
    const before = assetRow(tx, id)
    if (!before.isActive) throw new RuleError('El activo está retirado; reactívelo para modificarlo.', 409, 'asset_retired')
    assertReferences(tx, input, before)
    const after = { ...before, ...fields } as AssetRow
    if (!after.isDepreciable) after.usefulLifeMonths = null
    const opening = ['openingAccumulated', 'openingPeriod', 'openingInstallments'].some((k) => k in raw)
    if (opening) after.openingInstallments = openingInstallments(after, typed)
    assertFigures(after)
    const posted = postedByAsset(tx).get(id)
    if (posted) {
      const anchor = assertPostedChange(before, after, progressOf(before, posted), confirmRecalc)
      if (anchor) Object.assign(after, anchor)
    } else {
      after.anchorAccumulated = addMoney(after.openingAccumulated)
      after.anchorInstallments = after.openingInstallments
    }
    uniqueCode('un activo', after.code, () => {
      tx.db.update(a).set({ ...after, updatedAt: nowIso() }).where(eq(a.id, id)).run()
    })
    auditIn(tx, 'modificar', 'activo', id, { before, after: raw })
  })
  return getAsset(ctx, id)
}
