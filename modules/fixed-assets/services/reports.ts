import { and, asc, eq, gte, lte } from 'drizzle-orm'
import type { z } from 'zod'
import {
  addMoney, subMoney, ZERO, type faDepreciationQuery, type FaDepreciationReport, type FaRegister, type FaRegisterRow, type faRegisterQuery,
  type FaTotals,
} from '@accounting/shared'
import { faAssets as a, faDepreciationRuns as r } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { assetsQuery, statusOf, type JoinedAsset } from './assets-read.js'
import { accountsById, type AccountRow } from './common.js'
import { postedByAsset, progressOf, type AssetRow } from './progress.js'
import { runLines } from './runs.js'

// Assets the empresa had on a date: bought by then and not yet retired.
export const ownedAt = (x: AssetRow, at: string) => x.acquisitionDate <= at && (x.isActive || !x.retiredOn || x.retiredOn > at)

const emptyTotals = (): FaTotals => ({ count: 0, cost: ZERO, salvage: ZERO, depreciable: ZERO, accumulated: ZERO, bookValue: ZERO })

function addRow(t: FaTotals, x: FaRegisterRow): void {
  t.count++
  for (const k of ['cost', 'salvage', 'depreciable', 'accumulated', 'bookValue'] as const) t[k] = addMoney(t[k], x[k])
}

function groupOf(j: JoinedAsset, by: z.output<typeof faRegisterQuery>['groupBy'], accounts: Map<string, AccountRow>) {
  const pick = (code: string | null | undefined, name: string | null | undefined, none: string) =>
    code ? { key: code, label: `${code} - ${name ?? ''}` } : { key: '', label: none }
  if (by === 'area') return pick(j.locationCode, j.locationName, '(sin área)')
  if (by === 'responsable') return pick(j.custodianCode, j.custodianName, '(sin responsable)')
  if (by === 'cuenta') {
    const acc = accounts.get(j.asset.assetAccountId ?? '')
    return pick(acc?.code, acc?.name, '(sin cuenta del activo)')
  }
  return pick(j.categoryCode, j.categoryName, '')
}

// "Listado de activos", "por cuenta contable" and "Cuadro de activo fijo": one report at
// a date, grouped as asked. Accumulated depreciation comes from the lines (§6.3).
export function registerReport(ctx: Ctx, q: z.output<typeof faRegisterQuery>): FaRegister {
  const conds = [eq(a.empresaId, ctx.empresaId)]
  if (q.categoryId) conds.push(eq(a.categoryId, q.categoryId))
  if (q.locationId) conds.push(eq(a.locationId, q.locationId))
  if (q.custodianId) conds.push(eq(a.custodianId, q.custodianId))
  if (q.type) conds.push(eq(a.isDepreciable, q.type === 'depreciable'))
  const accounts = accountsById(ctx)
  const posted = postedByAsset(ctx, q.at)
  const code = (id: string | null) => (id ? accounts.get(id)?.code ?? null : null)
  const groups = new Map<string, FaRegister['groups'][number]>()
  const totals = emptyTotals()
  for (const j of assetsQuery(ctx).where(and(...conds)).orderBy(asc(a.code)).all()) {
    const x = j.asset
    if (!ownedAt(x, q.at)) continue
    const prog = progressOf(x, posted.get(x.id), q.at)
    if (q.status && statusOf({ ...x, isActive: true }, prog) !== q.status) continue
    const row: FaRegisterRow = {
      assetId: x.id, code: x.code, name: x.name, model: x.model, serial: x.serial, acquisitionDate: x.acquisitionDate,
      categoryName: j.categoryName, locationName: j.locationName, custodianName: j.custodianName,
      assetAccountCode: code(x.assetAccountId), accumAccountCode: code(x.accumAccountId), expenseAccountCode: code(x.expenseAccountId),
      costCenterCode: j.costCenterCode, lifeMonths: x.usefulLifeMonths, isDepreciable: x.isDepreciable,
      cost: x.acquisitionCost, salvage: x.salvageValue,
      depreciable: x.isDepreciable ? subMoney(x.acquisitionCost, x.salvageValue) : ZERO,
      accumulated: prog.accumulated, bookValue: subMoney(x.acquisitionCost, prog.accumulated),
    }
    const g = groupOf(j, q.groupBy, accounts)
    const group = groups.get(g.key) ?? { ...g, rows: [], totals: emptyTotals() }
    groups.set(g.key, group)
    group.rows.push(row)
    addRow(group.totals, row)
    addRow(totals, row)
  }
  return { at: q.at, groupBy: q.groupBy, groups: [...groups.values()].sort((x, y) => (x.key < y.key ? -1 : 1)), totals }
}

// "Listado de depreciaciones" by month range, by asset and month.
export function depreciationReport(ctx: Ctx, q: z.output<typeof faDepreciationQuery>): FaDepreciationReport {
  const conds = [eq(r.status, 'vigente'), gte(r.period, q.from), lte(r.period, q.to)]
  if (q.categoryId) conds.push(eq(a.categoryId, q.categoryId))
  if (q.locationId) conds.push(eq(a.locationId, q.locationId))
  const rows = runLines(ctx, and(...conds)).map(({ run, row }) => ({ ...row, period: run.period, date: run.date, entryLabel: run.entryLabel }))
  const months = new Map<string, { period: string; count: number; total: string }>()
  for (const x of rows) {
    const m = months.get(x.period) ?? { period: x.period, count: 0, total: ZERO }
    months.set(x.period, { ...m, count: m.count + 1, total: addMoney(m.total, x.amount) })
  }
  const byPeriod = [...months.values()].sort((x, y) => (x.period < y.period ? -1 : 1))
  return { from: q.from, to: q.to, rows, byPeriod, total: addMoney(ZERO, ...byPeriod.map((m) => m.total)) }
}
