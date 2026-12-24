import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm'
import type { LedgerEntryLine, LedgerMovementLine } from '@accounting/shared'
import { glCostCenters as cc, glEntryTypes as t, glJournalEntries as e, glJournalLines as l } from '../schema.js'
import { coaAccountsRef as a } from '../refs.js'
import type { Ctx } from '../lib/context.js'
import { countedEntries } from './balances.js'

// Read-only side of the `ledger` contract (contratos.md §1.1).

const lineCols = {
  lineId: l.id, lineNo: l.lineNo, accountId: l.accountId, accountCode: a.code, accountName: a.name,
  costCenterId: l.costCenterId, costCenterCode: cc.code, detail: l.detail, debit: l.debit, credit: l.credit,
}

export function entryLinesOf(ctx: Ctx, entryId: string): LedgerEntryLine[] {
  return ctx.db.select(lineCols).from(l)
    .innerJoin(e, eq(e.id, l.entryId)).innerJoin(a, eq(a.id, l.accountId)).leftJoin(cc, eq(cc.id, l.costCenterId))
    .where(and(eq(e.empresaId, ctx.empresaId), eq(l.entryId, entryId))).orderBy(asc(l.lineNo)).all()
}

export function accountMovements(ctx: Ctx, accountIds: string[], from: string, to: string): LedgerMovementLine[] {
  if (!accountIds.length) return []
  return ctx.db.select({
    ...lineCols, entryId: e.id, date: e.date, period: e.period, entryTypeId: e.entryTypeId, entryTypeCode: t.code,
    number: e.number, concept: e.concept, source: e.source, sourceRef: e.sourceRef,
  }).from(l)
    .innerJoin(e, eq(e.id, l.entryId)).innerJoin(t, eq(t.id, e.entryTypeId))
    .innerJoin(a, eq(a.id, l.accountId)).leftJoin(cc, eq(cc.id, l.costCenterId))
    .where(and(...countedEntries(ctx), inArray(l.accountId, accountIds), gte(e.date, from), lte(e.date, to)))
    .orderBy(asc(e.date), asc(t.code), asc(e.number), asc(l.lineNo)).all()
}
