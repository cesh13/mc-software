import { Decimal } from 'decimal.js'
import { and, eq, gte, isNotNull, lte, sql, type SQL } from 'drizzle-orm'
import type { z } from 'zod'
import { toMoney, toQty, type MovementSummary, type movementSummaryQuery } from '@accounting/shared'
import { invDocuments as d, invMovements as m, invMovementTypes as t } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { moneyOf, qtyOf, wholeSum } from '../lib/exact-sum.js'
import { items } from './reports.js'

const zero = () => new Decimal(0)
const blank = () => ({ openQ: zero(), openV: zero(), inQ: zero(), inV: zero(), outQ: zero(), outV: zero() })

// Documents of each type in the period that moved some of the wanted products.
function documentsByType(ctx: Ctx, wanted: Set<string>, conds: SQL[]): Map<string, number> {
  const seen = new Map<string, Set<string>>()
  const rows = ctx.db.selectDistinct({ typeId: d.typeId, documentId: m.documentId, itemId: m.itemId }).from(m)
    .innerJoin(d, eq(d.id, m.documentId)).where(and(...conds)).all()
  for (const r of rows) if (wanted.has(r.itemId)) seen.set(r.typeId, (seen.get(r.typeId) ?? new Set()).add(r.documentId))
  return new Map([...seen].map(([typeId, docs]) => [typeId, docs.size]))
}

// Movements of a period, by type and by product (legacy "Kardex resumido" and "Movimientos por
// fecha, resumido"). A void subtracts from the side it undoes, so an entry captured and voided
// in the period adds nothing. Without a warehouse, transfers do not count as in or out.
export function movementSummary(ctx: Ctx, q: z.output<typeof movementSummaryQuery>): MovementSummary {
  const conds: SQL[] = [eq(m.empresaId, ctx.empresaId), lte(m.date, q.to)]
  if (q.warehouseId) conds.push(eq(m.warehouseId, q.warehouseId))
  const catalog = items(ctx, q.groupId)
  const wanted = new Set(catalog.map((i) => i.id))
  const types = new Map(ctx.db.select().from(t).where(eq(t.empresaId, ctx.empresaId)).all().map((x) => [x.id, x]))
  const before = sql<number>`${m.date} < ${q.from}`
  const reversal = sql<number>`${isNotNull(m.reversalOf)}`
  const rows = ctx.db.select({
    itemId: m.itemId, typeId: d.typeId, before, reversal, direction: m.direction,
    quantity: wholeSum(m.quantity), totalCost: wholeSum(m.totalCost),
  }).from(m).innerJoin(d, eq(d.id, m.documentId)).where(and(...conds))
    .groupBy(m.itemId, d.typeId, before, reversal, m.direction).all()
  const docs = documentsByType(ctx, wanted, [...conds, gte(m.date, q.from)])

  const byItem = new Map<string, ReturnType<typeof blank>>()
  const byType = new Map<string, { qty: Decimal; value: Decimal }>()
  for (const r of rows) {
    if (!wanted.has(r.itemId)) continue
    const type = types.get(r.typeId)!
    const s = byItem.get(r.itemId) ?? blank()
    byItem.set(r.itemId, s)
    if (r.before) {
      const sign = r.direction === 'in' ? 1 : -1
      s.openQ = s.openQ.plus(qtyOf(r.quantity).mul(sign))
      s.openV = s.openV.plus(moneyOf(r.totalCost).mul(sign))
      continue
    }
    const sign = r.reversal ? -1 : 1
    const side = (r.direction === 'in') === !r.reversal ? 'in' : 'out'
    const qty = qtyOf(r.quantity).mul(sign)
    const value = moneyOf(r.totalCost).mul(sign)
    const transfer = type.direction === 'transfer'
    if (!transfer || q.warehouseId) {
      if (side === 'in') { s.inQ = s.inQ.plus(qty); s.inV = s.inV.plus(value) }
      else { s.outQ = s.outQ.plus(qty); s.outV = s.outV.plus(value) }
    }
    // A transfer has two rows for the same goods: count the one that leaves, unless one warehouse is asked.
    if (transfer && !q.warehouseId && side === 'in') continue
    const g = byType.get(r.typeId) ?? { qty: zero(), value: zero() }
    g.qty = g.qty.plus(qty)
    g.value = g.value.plus(value)
    byType.set(r.typeId, g)
  }

  const costs = ctx.can('inv.cost.view')
  const money = (v: Decimal) => (costs ? toMoney(v) : '')
  const sum = blank()
  const itemRows: MovementSummary['byItem'] = []
  for (const it of catalog) {
    const s = byItem.get(it.id)
    if (!s) continue
    sum.openV = sum.openV.plus(s.openV)
    sum.inV = sum.inV.plus(s.inV)
    sum.outV = sum.outV.plus(s.outV)
    if ([s.openQ, s.openV, s.inQ, s.inV, s.outQ, s.outV].every((v) => v.isZero())) continue
    itemRows.push({
      itemId: it.id, itemCode: it.code, itemName: it.name, unit: it.unit, groupCode: it.groupCode,
      openingQty: toQty(s.openQ), inQty: toQty(s.inQ), outQty: toQty(s.outQ), closingQty: toQty(s.openQ.plus(s.inQ).minus(s.outQ)),
      openingValue: money(s.openV), inValue: money(s.inV), outValue: money(s.outV), closingValue: money(s.openV.plus(s.inV).minus(s.outV)),
    })
  }
  const order = { in: 0, out: 1, transfer: 2 }
  return {
    byType: [...byType].map(([typeId, g]) => {
      const type = types.get(typeId)!
      return {
        typeId, typeCode: type.code, typeName: type.name, direction: type.direction,
        documents: docs.get(typeId) ?? 0, quantity: toQty(g.qty), value: money(g.value),
      }
    }).sort((a, b) => order[a.direction] - order[b.direction] || a.typeCode.localeCompare(b.typeCode)),
    byItem: itemRows,
    totals: {
      openingValue: money(sum.openV), inValue: money(sum.inV), outValue: money(sum.outV),
      closingValue: money(sum.openV.plus(sum.inV).minus(sum.outV)),
    },
  }
}
