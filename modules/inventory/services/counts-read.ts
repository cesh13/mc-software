import { Decimal } from 'decimal.js'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { toQty, type InvCount, type InvCountDocument, type InvCountLine, type InvCountSummary } from '@accounting/shared'
import {
  invCountLines as cl, invCountSessions as cs, invDocuments as d, invGroups as g, invItems as i,
  invMovementTypes as ty, invWarehouses as w,
} from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { notFound } from './common.js'
import { sums } from './reports.js'

export type SessionRow = typeof cs.$inferSelect

export function sessionRow(ctx: Ctx, id: string): SessionRow {
  const row = ctx.db.select().from(cs).where(and(eq(cs.id, id), eq(cs.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('La toma física')
  return row
}

// Stock of a warehouse at a date by product and lot. A product that does not
// track lots counts as one line, whatever lots its old movements carry.
export function stockForCount(ctx: Ctx, warehouseId: string, at: string) {
  const tracked = new Set(ctx.db.select({ id: i.id }).from(i)
    .where(and(eq(i.empresaId, ctx.empresaId), eq(i.tracksLots, true))).all().map((r) => r.id))
  const lotOf = (itemId: string, lotNo: string | null) => (tracked.has(itemId) ? lotNo : null)
  const stock = sums(ctx, at, (r) => countKey(r.itemId, lotOf(r.itemId, r.lotNo)), warehouseId)
  return { stock, of: (itemId: string, lotNo: string | null) => stock.get(countKey(itemId, lotOf(itemId, lotNo)))?.qty ?? new Decimal(0) }
}
export const countKey = (itemId: string, lotNo: string | null) => `${itemId}|${lotNo ?? ''}`

const summary = {
  id: cs.id, number: cs.number, date: cs.date, warehouseId: cs.warehouseId, warehouseCode: w.code, warehouseName: w.name,
  groupCode: g.code, notes: cs.notes, status: cs.status, approvedAt: cs.approvedAt,
}
const summaries = (ctx: Ctx) => ctx.db.select(summary).from(cs)
  .innerJoin(w, eq(w.id, cs.warehouseId)).leftJoin(g, eq(g.id, cs.groupId)).$dynamic()

export function listCounts(ctx: Ctx): InvCountSummary[] {
  return summaries(ctx).where(eq(cs.empresaId, ctx.empresaId)).orderBy(desc(cs.date), desc(cs.number)).all()
}

export function getCount(ctx: Ctx, id: string): InvCount {
  const row = sessionRow(ctx, id)
  const head = summaries(ctx).where(eq(cs.id, id)).get()!
  const live = row.status === 'aprobada' ? null : stockForCount(ctx, row.warehouseId, row.date)
  const lines: InvCountLine[] = ctx.db.select({
    id: cl.id, lineNo: cl.lineNo, itemId: cl.itemId, itemCode: i.code, itemName: i.name, unit: i.unit,
    lotNo: cl.lotNo, expiresOn: cl.expiresOn, countedQty: cl.countedQty, systemQty: cl.systemQty,
  }).from(cl).innerJoin(i, eq(i.id, cl.itemId)).where(eq(cl.sessionId, id)).orderBy(asc(cl.lineNo)).all()
    .map((l) => {
      const system = live ? live.of(l.itemId, l.lotNo) : new Decimal(l.systemQty ?? 0)
      return {
        ...l, systemQty: toQty(system),
        difference: l.countedQty === null ? null : toQty(new Decimal(l.countedQty).minus(system)),
      }
    })
  const ids = [row.inDocumentId, row.outDocumentId].filter((x): x is string => !!x)
  const docs = new Map<string, InvCountDocument>(!ids.length ? [] : ctx.db
    .select({ id: d.id, typeCode: ty.code, number: d.number }).from(d).innerJoin(ty, eq(ty.id, d.typeId))
    .where(inArray(d.id, ids)).all().map((x) => [x.id, x]))
  return {
    ...head, lines,
    inDocument: docs.get(row.inDocumentId ?? '') ?? null, outDocument: docs.get(row.outDocumentId ?? '') ?? null,
  }
}
