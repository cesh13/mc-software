import { Decimal } from 'decimal.js'
import { and, asc, eq, isNotNull, lte, or } from 'drizzle-orm'
import { addMoney, toMoney, ZERO, type BnkDirection, type Money } from '@accounting/shared'
import type { Ctx } from '@accounting/shared/server'
import { bnkAccounts, bnkDocuments as d, bnkTransactionTypes as t } from '../schema.js'

// What each document does to a bank account. The only place that knows how a
// transfer moves two accounts, that the tax adds to the charge, and that a
// document voided in a closed month counts until its reversal.
export type Leg = {
  documentId: string; accountId: string; date: string; typeCode: string; number: string
  payeeName: string | null; concept: string; direction: BnkDirection; amount: Money; reversal: boolean
  kind: string; postDatedFor: string | null; reversedOn: string | null; glEntryId: string | null
}

export function legsUntil(ctx: Ctx, at: string, accountId?: string): Leg[] {
  const rows = ctx.db.select({ doc: d, typeCode: t.code }).from(d).innerJoin(t, eq(t.id, d.typeId)).where(and(
    eq(d.empresaId, ctx.empresaId), lte(d.date, at),
    or(eq(d.status, 'issued'), isNotNull(d.reversedOn)),
    accountId ? or(eq(d.accountId, accountId), eq(d.destAccountId, accountId)) : undefined,
  )).orderBy(asc(d.date), asc(d.createdAt), asc(d.id)).all()
  const out: Leg[] = []
  const push = (leg: Leg) => {
    if (accountId && leg.accountId !== accountId) return
    out.push(leg)
    if (leg.reversedOn && leg.reversedOn <= at) {
      out.push({ ...leg, date: leg.reversedOn, direction: leg.direction === 'in' ? 'out' : 'in', reversal: true })
    }
  }
  for (const { doc: x, typeCode } of rows) {
    const base = {
      documentId: x.id, date: x.date, typeCode, number: x.number, payeeName: x.payeeName, concept: x.concept,
      reversal: false, kind: x.kind, postDatedFor: x.postDatedFor, reversedOn: x.reversedOn, glEntryId: x.glEntryId,
    }
    push({ ...base, accountId: x.accountId, direction: x.direction, amount: addMoney(x.amount, x.liofAmount) })
    if (x.destAccountId) push({ ...base, accountId: x.destAccountId, direction: 'in', amount: x.amount })
  }
  // Reversals fall later than the document they undo.
  return out.sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0))
}

type AccountRow = typeof bnkAccounts.$inferSelect

export function sumLegs(legs: Leg[]): { in: Money; out: Money; net: Money } {
  let inn = new Decimal(0)
  let out = new Decimal(0)
  for (const l of legs) {
    if (l.direction === 'in') inn = inn.plus(l.amount)
    else out = out.plus(l.amount)
  }
  return { in: toMoney(inn), out: toMoney(out), net: toMoney(inn.minus(out)) }
}

// Balance of an account given its legs up to `at`.
export function balanceOf(account: AccountRow, legs: Leg[], at: string): Money {
  const opening = account.openingDate <= at ? account.openingBalance : ZERO
  return addMoney(opening, sumLegs(legs.filter((l) => l.date <= at)).net)
}
