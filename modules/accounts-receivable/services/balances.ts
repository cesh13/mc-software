import { and, asc, eq, gt, inArray, isNull, lte, or, type SQL } from 'drizzle-orm'
import { addMoney, subMoney, type ArDocKind, type Money } from '@accounting/shared'
import { arApplications as a, arDocuments as d, arReceipts as r } from '../schema.js'
import type { Ctx } from '../lib/context.js'

export const DEBIT_KINDS: ArDocKind[] = ['invoice', 'debit_note', 'charge']
export const isDebit = (kind: ArDocKind) => DEBIT_KINDS.includes(kind)

export type DocRow = typeof d.$inferSelect
export type ReceiptRow = typeof r.$inferSelect

// In force at a date: a document voided later still counted then.
const aliveAt = (at?: string): SQL | undefined => (at ? and(lte(d.date, at), or(isNull(d.voidedOn), gt(d.voidedOn, at))) : eq(d.status, 'vigente'))
const receiptAliveAt = (at?: string): SQL | undefined =>
  at ? and(lte(r.date, at), or(isNull(r.voidedOn), gt(r.voidedOn, at))) : isNull(r.voidedOn)
const appliedAt = (at?: string): SQL | undefined =>
  at ? and(lte(a.date, at), or(isNull(a.reversedOn), gt(a.reversedOn, at))) : isNull(a.reversedOn)

export const documentsAt = (ctx: Ctx, partyId?: string, at?: string): DocRow[] =>
  ctx.db.select().from(d).where(and(eq(d.empresaId, ctx.empresaId), partyId ? eq(d.partyId, partyId) : undefined, aliveAt(at)))
    .orderBy(asc(d.date), asc(d.createdAt)).all()

export const receiptsAt = (ctx: Ctx, partyId?: string, at?: string): ReceiptRow[] =>
  ctx.db.select().from(r).where(and(eq(r.empresaId, ctx.empresaId), partyId ? eq(r.partyId, partyId) : undefined, receiptAliveAt(at)))
    .orderBy(asc(r.date), asc(r.createdAt)).all()

// Amount applied per document paid, receipt used and credit used.
export function applied(ctx: Ctx, at?: string, documentIds?: string[]) {
  const rows = ctx.db.select().from(a)
    .where(and(eq(a.empresaId, ctx.empresaId), appliedAt(at), documentIds ? inArray(a.documentId, documentIds) : undefined)).all()
  const sums = { document: new Map<string, Money>(), receipt: new Map<string, Money>(), credit: new Map<string, Money>() }
  const add = (m: Map<string, Money>, id: string | null, v: Money) => id && m.set(id, addMoney(m.get(id) ?? '0', v))
  for (const x of rows) {
    add(sums.document, x.documentId, x.amount)
    add(sums.receipt, x.receiptId, x.amount)
    add(sums.credit, x.creditId, x.amount)
  }
  return sums
}
export type Applied = ReturnType<typeof applied>

export const openAmount = (doc: DocRow, s: Applied): Money =>
  subMoney(doc.total, (isDebit(doc.kind) ? s.document : s.credit).get(doc.id) ?? '0')
export const unapplied = (x: ReceiptRow, s: Applied): Money => subMoney(x.amount, s.receipt.get(x.id) ?? '0')

// What the customer owes minus everything in their favour, applied or not.
export function partyBalance(ctx: Ctx, partyId: string, at?: string): Money {
  const docs = documentsAt(ctx, partyId, at)
  const debits = docs.filter((x) => isDebit(x.kind)).map((x) => x.total)
  const credits = docs.filter((x) => !isDebit(x.kind)).map((x) => x.total)
  return subMoney(addMoney(...debits), addMoney(...credits, ...receiptsAt(ctx, partyId, at).map((x) => x.amount)))
}
