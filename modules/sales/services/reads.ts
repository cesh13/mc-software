import { and, desc, eq, gte, like, lte, or, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { isIsoDate, SALE_TYPES, type SaleCustomer, type SaleDocument, type SaleLine, type SaleSummary } from '@accounting/shared'
import { salDocuments as d } from '../schema.js'
import { dteOf, SOURCE, type Ctx } from '../lib/context.js'
import { creditedOf, documentRow, linesOf, type DocRow } from './notes.js'

const date = z.string().refine(isIsoDate, 'Fecha inválida.').optional()
export const listQuery = z.object({
  from: date, to: date, type: z.enum(SALE_TYPES).optional(), partyId: z.string().optional(), status: z.enum(['emitido', 'anulado']).optional(),
  q: z.string().trim().max(60).optional(), limit: z.coerce.number().int().min(1).max(5000).default(500),
})

const toSummary = (ctx: Ctx, r: DocRow): SaleSummary => ({
  id: r.id, type: r.type, number: r.number, date: r.date, dueDate: r.dueDate, condition: r.condition, partyId: r.partyId, customerName: r.customerName,
  total: r.total, vat: r.vat, status: r.status, dteState: dteOf(ctx)?.status({ source: SOURCE, sourceRef: r.id })?.state ?? null,
})

export function listDocuments(ctx: Ctx, q: z.output<typeof listQuery>): SaleSummary[] {
  const conds: (SQL | undefined)[] = [
    eq(d.empresaId, ctx.empresaId), q.from ? gte(d.date, q.from) : undefined, q.to ? lte(d.date, q.to) : undefined,
    q.type ? eq(d.type, q.type) : undefined, q.partyId ? eq(d.partyId, q.partyId) : undefined, q.status ? eq(d.status, q.status) : undefined,
    q.q ? or(like(d.number, `%${q.q}%`), like(d.customerName, `%${q.q}%`)) : undefined,
  ]
  return ctx.db.select().from(d).where(and(...conds)).orderBy(desc(d.date), desc(d.createdAt)).limit(q.limit).all().map((r) => toSummary(ctx, r))
}

export function getDocument(ctx: Ctx, id: string): SaleDocument {
  const r = documentRow(ctx, id)
  const cost = ctx.can('sal.cost.view')
  const rows = linesOf(ctx, id)
  const credited = creditedOf(ctx, rows.map((x) => x.id))
  const lines = rows.map((x): SaleLine => ({
    id: x.id, lineNo: x.lineNo, itemId: x.itemId, code: x.code, description: x.description, unitCode: x.unitCode, quantity: x.quantity,
    unitPrice: x.unitPrice, discountPct: x.discountPct, discount: x.discount, amount: x.amount, vat: x.vat, tax: x.tax, lotNo: x.lotNo,
    originalLineId: x.originalLineId, returnedQty: credited.get(x.id)?.returned.toString() ?? '0',
    ...(cost ? { unitCost: x.unitCost, totalCost: x.totalCost } : {}),
  }))
  const related = ctx.db.select().from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.originalId, id))).all().map((x) => toSummary(ctx, x))
  const original = r.originalId ? ctx.db.select({ number: d.number }).from(d).where(eq(d.id, r.originalId)).get() : null
  return {
    ...toSummary(ctx, r), seriesId: r.seriesId, time: r.time, customer: JSON.parse(r.customer) as SaleCustomer, warehouseId: r.warehouseId,
    salespersonId: r.salespersonId, purchaseOrder: r.purchaseOrder, paymentCode: r.paymentCode, paymentRef: r.paymentRef, notes: r.notes,
    originalId: r.originalId, originalNumber: original?.number ?? null, reason: r.reason, entryId: r.entryId, voidReason: r.voidReason,
    voidedAt: r.voidedAt, discount: r.discount, taxable: r.taxable, exempt: r.exempt, nonSubject: r.nonSubject, vatWithheld: r.vatWithheld,
    vatPerceived: r.vatPerceived, freight: r.freight, insurance: r.insurance, createdAt: r.createdAt, lines, related,
    dte: dteOf(ctx)?.status({ source: SOURCE, sourceRef: id }) ?? null,
    ...(cost ? { totalCost: r.totalCost } : {}),
  }
}

