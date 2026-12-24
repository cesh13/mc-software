import { and, asc, desc, eq, gte, lte, or, sql, type SQL } from 'drizzle-orm'
import { RuleError } from '@accounting/shared/server'
import { AMOUNT_SEARCH_LIMIT, type AmountHit, type AmountSearchResult, type amountSearchQuery } from '@accounting/shared'
import type { z } from 'zod'
import { glCostCenters as cc, glEntryTypes as t, glJournalEntries as e, glJournalLines as l } from '../schema.js'
import { coaAccountsRef as acc } from '../refs.js'
import { centsToMoney, fromSqlCents, sqlCents, toCents } from '../lib/cents.js'
import type { Ctx } from '../lib/context.js'
import { numberOrder } from './entries-read.js'

type Query = z.output<typeof amountSearchQuery>

const header = {
  entryId: e.id, period: e.period, date: e.date, entryTypeCode: t.code, number: e.number, concept: e.concept,
  status: e.status, source: e.source, isActive: e.isActive,
}
const order = [desc(e.date), asc(t.code), asc(numberOrder), asc(e.id)]

// Condition "this side's cents fall in the range", for the requested sides.
function inRange(q: Query, debit: SQL<number>, credit: SQL<number>): SQL {
  const min = Number(toCents(q.amount))
  const max = Number(toCents(q.amountTo ?? q.amount))
  if (min > max) throw new RuleError('El monto inicial es mayor que el final.', 400, 'invalid_range')
  // A zero never matches: every line has one side at zero.
  const hit = (c: SQL<number>) => sql`(${c} between ${min} and ${max} and ${c} <> 0)`
  if (q.side === 'cargo') return hit(debit)
  if (q.side === 'abono') return hit(credit)
  return or(hit(debit), hit(credit))!
}

function byLine(ctx: Ctx, q: Query, where: SQL[]): AmountHit[] {
  if (q.accountId) where.push(eq(l.accountId, q.accountId))
  return ctx.db
    .select({
      ...header, lineNo: l.lineNo, accountCode: acc.code, accountName: acc.name, costCenterCode: cc.code,
      detail: l.detail, debit: l.debit, credit: l.credit,
    })
    .from(l)
    .innerJoin(e, eq(e.id, l.entryId))
    .innerJoin(t, eq(t.id, e.entryTypeId))
    .innerJoin(acc, eq(acc.id, l.accountId))
    .leftJoin(cc, eq(cc.id, l.costCenterId))
    .where(and(...where, inRange(q, sqlCents(l.debit), sqlCents(l.credit))))
    .orderBy(...order, asc(l.lineNo))
    .limit(AMOUNT_SEARCH_LIMIT + 1)
    .all()
}

function byTotal(ctx: Ctx, q: Query, where: SQL[]): AmountHit[] {
  if (q.accountId) {
    where.push(sql`exists (select 1 from ${l} x where x.entry_id = ${e.id} and x.account_id = ${q.accountId})`)
  }
  const debit = sql<number>`coalesce(sum(${sqlCents(l.debit)}), 0)`
  const credit = sql<number>`coalesce(sum(${sqlCents(l.credit)}), 0)`
  return ctx.db
    .select({ ...header, debit, credit })
    .from(e)
    .innerJoin(t, eq(t.id, e.entryTypeId))
    .innerJoin(l, eq(l.entryId, e.id))
    .where(and(...where))
    .groupBy(e.id)
    .having(inRange(q, debit, credit))
    .orderBy(...order)
    .limit(AMOUNT_SEARCH_LIMIT + 1)
    .all()
    .map((r) => ({
      ...r, lineNo: null, accountCode: null, accountName: null, costCenterCode: null, detail: null,
      debit: centsToMoney(fromSqlCents(r.debit)), credit: centsToMoney(fromSqlCents(r.credit)),
    }))
}

// "Consultar Montos": entries (any month) with a line or a total of that amount.
export function searchByAmount(ctx: Ctx, q: Query): AmountSearchResult {
  if (q.from && q.to && q.from > q.to) {
    throw new RuleError('La fecha inicial es posterior a la final.', 400, 'invalid_range')
  }
  const where: SQL[] = [eq(e.empresaId, ctx.empresaId)]
  if (q.from) where.push(gte(e.date, q.from))
  if (q.to) where.push(lte(e.date, q.to))
  if (!q.includeVoided) where.push(eq(e.isActive, true))
  const hits = q.scope === 'total' ? byTotal(ctx, q, where) : byLine(ctx, q, where)
  return { hits: hits.slice(0, AMOUNT_SEARCH_LIMIT), truncated: hits.length > AMOUNT_SEARCH_LIMIT }
}
