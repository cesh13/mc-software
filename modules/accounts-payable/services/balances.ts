import { Decimal } from 'decimal.js'
import { and, eq } from 'drizzle-orm'
import { toMoney, ZERO, type Money } from '@accounting/shared'
import type { Ctx } from '@accounting/shared/server'
import { apDocuments as d, apPaymentApplications as pa, apPayments as p } from '../schema.js'
import { countsAt, NOW, type DocRow } from './common.js'

export type Balance = { debits: Money; credits: Money; paid: Money; balance: Money }

// What is owed on each document at a date. The only place that says it: total
// + debit notes − credit notes − payments, each counted if alive on that day.
// Notes have no balance of their own. An unapplied note (legacy) is not counted.
export function balancesAt(ctx: Ctx, docs: DocRow[], at = NOW): Map<string, Balance> {
  const acc = new Map(docs.map((x) => [x.id, { debits: new Decimal(0), credits: new Decimal(0), paid: new Decimal(0) }]))
  const notes = ctx.db.select().from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.isNote, true))).all()
  for (const n of notes) {
    const target = n.appliesToId && acc.get(n.appliesToId)
    if (!target || !countsAt({ ...n, date: n.receivedDate }, at)) continue
    if (n.effect === 'increase') target.debits = target.debits.plus(n.total)
    else target.credits = target.credits.plus(n.total)
  }
  for (const x of paymentLines(ctx)) {
    const target = acc.get(x.documentId)
    if (target && countsAt(x, at)) target.paid = target.paid.plus(x.amount)
  }
  return new Map(docs.map((x) => {
    const a = acc.get(x.id)!
    const own = !x.isNote && countsAt({ ...x, date: x.receivedDate }, at)
    return [x.id, {
      debits: toMoney(a.debits), credits: toMoney(a.credits), paid: toMoney(a.paid),
      balance: own ? toMoney(new Decimal(x.total).plus(a.debits).minus(a.credits).minus(a.paid)) : ZERO,
    }]
  }))
}

export const balanceOf = (ctx: Ctx, doc: DocRow): Balance => balancesAt(ctx, [doc]).get(doc.id)!

// Every payment of every document, voided ones included.
export function paymentLines(ctx: Ctx, documentId?: string) {
  return ctx.db.select({
    id: p.id, documentId: pa.documentId, partyId: p.partyId, amount: pa.amount, date: p.date, reference: p.reference,
    source: p.source, reason: p.reason, status: p.status, reversedOn: p.reversedOn, bankDocumentId: p.bankDocumentId,
  }).from(pa).innerJoin(p, eq(p.id, pa.paymentId))
    .where(and(eq(p.empresaId, ctx.empresaId), documentId ? eq(pa.documentId, documentId) : undefined)).all()
}

// Live payments and notes, which freeze a document.
export function liveMovements(ctx: Ctx, documentId: string): { payments: number; notes: number } {
  return {
    payments: paymentLines(ctx, documentId).filter((x) => x.status === 'open').length,
    notes: ctx.db.select({ id: d.id }).from(d).where(and(eq(d.appliesToId, documentId), eq(d.status, 'open'))).all().length,
  }
}
