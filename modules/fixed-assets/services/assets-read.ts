import { and, asc, eq, like, or } from 'drizzle-orm'
import type { z } from 'zod'
import { monthlyDepreciation, subMoney, isZeroMoney, type FaAsset, type faAssetListQuery } from '@accounting/shared'
import { glCostCentersRef as cc, ptyPartiesRef as p } from '../refs.js'
import { faAssets as a, faCategories as c, faCustodians as u, faLocations as o } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { notFound } from './common.js'
import { basisOf, postedByAsset, progressOf, remainingOf, type AssetRow, type Progress } from './progress.js'

const cols = {
  asset: a,
  categoryCode: c.code, categoryName: c.name,
  locationCode: o.code, locationName: o.name,
  custodianCode: u.code, custodianName: u.name,
  costCenterCode: cc.code, supplierCode: p.code, supplierName: p.name,
}

export function assetsQuery(ctx: Ctx) {
  return ctx.db.select(cols).from(a)
    .innerJoin(c, eq(c.id, a.categoryId))
    .leftJoin(o, eq(o.id, a.locationId))
    .leftJoin(u, eq(u.id, a.custodianId))
    .leftJoin(cc, eq(cc.id, a.costCenterId))
    .leftJoin(p, eq(p.id, a.supplierId))
}
export type JoinedAsset = ReturnType<ReturnType<typeof assetsQuery>['all']>[number]

export function statusOf(row: AssetRow, prog: Progress): FaAsset['status'] {
  if (!row.isActive) return 'retirado'
  return row.isDepreciable && isZeroMoney(remainingOf(row, prog.accumulated)) ? 'depreciado' : 'vigente'
}

function view(j: JoinedAsset, prog: Progress): FaAsset {
  const { asset, ...names } = j
  const {
    empresaId: _e, method: _m, anchorAccumulated: _aa, anchorInstallments: _ai, legacyKey: _k, legacySupplier, createdAt: _c,
    updatedAt: _u, ...rest
  } = asset
  return {
    ...rest, ...names,
    // An imported supplier that matches no party still shows its old code.
    supplierCode: names.supplierCode ?? legacySupplier,
    status: statusOf(asset, prog),
    depreciable: asset.isDepreciable ? subMoney(asset.acquisitionCost, asset.salvageValue) : '0.00',
    monthly: monthlyDepreciation(basisOf(asset)),
    accumulated: prog.accumulated,
    bookValue: subMoney(asset.acquisitionCost, prog.accumulated),
    remaining: remainingOf(asset, prog.accumulated),
    installments: prog.installments,
    lastPeriod: prog.lastPeriod,
  }
}

export function listAssets(ctx: Ctx, q: z.output<typeof faAssetListQuery>): FaAsset[] {
  const conds = [eq(a.empresaId, ctx.empresaId)]
  if (q.inactive !== '1') conds.push(eq(a.isActive, true))
  if (q.categoryId) conds.push(eq(a.categoryId, q.categoryId))
  if (q.q) {
    const pattern = `%${q.q}%`
    conds.push(or(like(a.code, pattern), like(a.name, pattern), like(a.serial, pattern), like(a.model, pattern))!)
  }
  const posted = postedByAsset(ctx)
  return assetsQuery(ctx).where(and(...conds)).orderBy(asc(a.code)).all()
    .map((j) => view(j, progressOf(j.asset, posted.get(j.asset.id))))
}

export function assetRow(ctx: Ctx, id: string): AssetRow {
  const row = ctx.db.select().from(a).where(and(eq(a.id, id), eq(a.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El activo')
  return row
}

export function getAsset(ctx: Ctx, id: string): FaAsset {
  const j = assetsQuery(ctx).where(and(eq(a.id, id), eq(a.empresaId, ctx.empresaId))).get()
  if (!j) throw notFound('El activo')
  return view(j, progressOf(j.asset, postedByAsset(ctx).get(id)))
}

// Next free code after the highest number used with a prefix: 'EQU' → 'EQU014'.
export function suggestCode(ctx: Ctx, rawPrefix: string): string {
  const prefix = rawPrefix.trim().toUpperCase().slice(0, 7)
  const codes = ctx.db.select({ code: a.code }).from(a).where(eq(a.empresaId, ctx.empresaId)).all()
  let max = 0
  let width = 3
  for (const { code } of codes) {
    const digits = code.startsWith(prefix) ? code.slice(prefix.length) : ''
    if (!/^\d+$/.test(digits)) continue
    if (Number(digits) > max) max = Number(digits)
    width = Math.max(width, digits.length)
  }
  return `${prefix}${String(max + 1).padStart(Math.min(width, 10 - prefix.length), '0')}`
}
