import { Decimal } from 'decimal.js'
import { and, eq, isNull, lte, max } from 'drizzle-orm'
import type { z } from 'zod'
import { toQty, type ExpiryRow, type expiryQuery, type StockAlertRow, type stockAlertQuery } from '@accounting/shared'
import { invDocuments as d, invMovements as m, invWarehouses as w } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { movementTypes } from './catalogs.js'
import { items, sums } from './reports.js'

const DAY = 86_400_000
const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10)

// Last date each product came in and went out, without voided documents nor transfers
// (moving goods between warehouses is not a purchase or a sale).
function lastDates(ctx: Ctx, at: string) {
  const transfers = new Set(movementTypes.list(ctx, true).filter((t) => t.direction === 'transfer').map((t) => t.id))
  const rows = ctx.db.select({ itemId: m.itemId, direction: m.direction, typeId: d.typeId, date: max(m.date) }).from(m)
    .innerJoin(d, eq(d.id, m.documentId))
    .where(and(eq(m.empresaId, ctx.empresaId), lte(m.date, at), isNull(m.reversalOf), eq(d.status, 'aplicado')))
    .groupBy(m.itemId, m.direction, d.typeId).all()
  const out = new Map<string, { in: string | null; out: string | null }>()
  for (const r of rows) {
    if (transfers.has(r.typeId)) continue
    const cur = out.get(r.itemId) ?? { in: null, out: null }
    if (r.date && (!cur[r.direction] || r.date > cur[r.direction]!)) cur[r.direction] = r.date
    out.set(r.itemId, cur)
  }
  return out
}

// Warnings by product (legacy "Reporte de Advertencias"), on the stock of all the warehouses.
export function stockAlerts(ctx: Ctx, q: z.output<typeof stockAlertQuery>): StockAlertRow[] {
  const stock = sums(ctx, q.at, (r) => r.itemId)
  const last = lastDates(ctx, q.at)
  const since = addDays(q.at, -q.days)
  const rows: StockAlertRow[] = []
  for (const it of items(ctx, q.groupId)) {
    const qty = stock.get(it.id)?.qty ?? new Decimal(0)
    if (!it.isActive && qty.isZero()) continue
    const min = it.minQty ? new Decimal(it.minQty) : null
    const maxQty = it.maxQty ? new Decimal(it.maxQty) : null
    const dates = last.get(it.id) ?? { in: null, out: null }
    const hit = {
      bajo_minimo: !!min && qty.lt(min),
      // Zero in the maximum means it was never set.
      sobre_maximo: !!maxQty && maxQty.gt(0) && qty.gt(maxQty),
      en_cero: qty.isZero(),
      negativa: qty.lt(0),
      sin_salidas: qty.gt(0) && (!dates.out || dates.out < since),
    }[q.alert]
    if (!hit) continue
    const target = maxQty && min && maxQty.gt(min) ? maxQty : min
    rows.push({
      itemId: it.id, itemCode: it.code, itemName: it.name, unit: it.unit, groupCode: it.groupCode,
      quantity: toQty(qty), minQty: it.minQty, maxQty: it.maxQty,
      suggested: min && target && qty.lt(min) ? toQty(target.minus(qty)) : null,
      lastIn: dates.in, lastOut: dates.out,
    })
  }
  return rows
}

// Lots with stock that expired or expire within `days`, the soonest first.
export function expiryReport(ctx: Ctx, q: z.output<typeof expiryQuery>): ExpiryRow[] {
  const until = addDays(q.at, q.days)
  const catalog = new Map(items(ctx, q.groupId).map((i) => [i.id, i]))
  const whs = new Map(ctx.db.select().from(w).where(eq(w.empresaId, ctx.empresaId)).all().map((x) => [x.id, x.code]))
  // The expiry of a lot is known from the entry, which may be in another warehouse.
  const lotOf = (r: { itemId: string; lotNo: string | null }) => `${r.itemId}|${r.lotNo ?? ''}`
  const expiry = sums(ctx, q.at, lotOf)
  const rows: ExpiryRow[] = []
  for (const [key, s] of sums(ctx, q.at, (r) => `${r.warehouseId}|${lotOf(r)}`, q.warehouseId)) {
    const [warehouseId, itemId, ...lot] = key.split('|')
    const lotNo = lot.join('|')
    const it = catalog.get(itemId!)
    const expiresOn = expiry.get(`${itemId}|${lotNo}`)?.expiresOn
    if (!it || !lotNo || !expiresOn || expiresOn > until || !s.qty.gt(0)) continue
    rows.push({
      itemId: it.id, itemCode: it.code, itemName: it.name, unit: it.unit, groupCode: it.groupCode,
      warehouseCode: whs.get(warehouseId!) ?? '', lotNo, expiresOn,
      daysLeft: Math.round((Date.parse(expiresOn) - Date.parse(q.at)) / DAY), quantity: toQty(s.qty),
    })
  }
  return rows.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.itemCode.localeCompare(b.itemCode) || a.lotNo.localeCompare(b.lotNo) || a.warehouseCode.localeCompare(b.warehouseCode))
}
