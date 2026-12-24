import { and, asc, desc, eq, gte, like, lte, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { bankDocumentQuery, BankDocument, BankDocumentSummary } from '@accounting/shared'
import { notFound, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { ptyPartiesRef as party } from '../refs.js'
import { bnkAccounts as a, bnkDocuments as d, bnkReconciliationItems as ri, bnkTransactionTypes as t } from '../schema.js'
import { docRow, ledgerOf, payablesOf } from './common.js'
import { blockedReason } from './document-state.js'
import { linesOf } from './documents-write.js'

const LIST_LIMIT = 1000
const dest = alias(a, 'dest')

function select(ctx: Ctx) {
  return ctx.db.select({ doc: d, account: a, typeCode: t.code, typeName: t.name, partyName: party.name, destNumber: dest.code })
    .from(d).innerJoin(a, eq(a.id, d.accountId)).innerJoin(t, eq(t.id, d.typeId))
    .leftJoin(party, eq(party.id, d.partyId)).leftJoin(dest, eq(dest.id, d.destAccountId))
}
type Joined = ReturnType<ReturnType<typeof select>['all']>[number]

function summary(r: Joined, reconciled: Set<string>): BankDocumentSummary {
  const x = r.doc
  return {
    id: x.id, accountId: x.accountId, accountNumber: r.account.code, accountName: r.account.name,
    typeId: x.typeId, typeCode: r.typeCode, typeName: r.typeName, kind: x.kind, direction: x.direction,
    number: x.number, date: x.date, amount: x.amount, liofAmount: x.liofAmount, payeeName: x.payeeName, concept: x.concept,
    partyId: x.partyId, partyName: r.partyName, destAccountId: x.destAccountId, destAccountNumber: r.destNumber,
    postDatedFor: x.postDatedFor, status: x.status, voidReason: x.voidReason, reversedOn: x.reversedOn,
    printed: !!x.printedAt, reconciled: reconciled.has(x.id), isLinked: x.origin === 'enlazado',
  }
}

const reconciledIds = (ctx: Ctx) => new Set(ctx.db.select({ id: ri.documentId }).from(ri)
  .innerJoin(d, eq(d.id, ri.documentId)).where(eq(d.empresaId, ctx.empresaId)).all().map((r) => r.id))

export function listDocuments(ctx: Ctx, q: z.output<typeof bankDocumentQuery>): BankDocumentSummary[] {
  const text = q.q ? `%${q.q}%` : null
  const rows = select(ctx).where(and(
    eq(d.empresaId, ctx.empresaId),
    q.from ? gte(d.date, q.from) : undefined, q.to ? lte(d.date, q.to) : undefined,
    q.accountId ? or(eq(d.accountId, q.accountId), eq(d.destAccountId, q.accountId)) : undefined,
    q.typeId ? eq(d.typeId, q.typeId) : undefined, q.kind ? eq(d.kind, q.kind) : undefined,
    q.partyId ? eq(d.partyId, q.partyId) : undefined,
    text ? or(like(d.number, text), like(d.payeeName, text), like(d.concept, text)) : undefined,
  )).orderBy(desc(d.date), asc(t.code), desc(d.number)).limit(LIST_LIMIT).all()
  const marks = reconciledIds(ctx)
  return rows.map((r) => summary(r, marks))
}

export function getDocument(ctx: Ctx, id: string): BankDocument {
  const r = select(ctx).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!r) throw notFound('El documento')
  const x = docRow(ctx, id)
  const lines = x.glEntryId ? ledgerOf(ctx).lines(x.glEntryId) : []
  const entry = x.glEntryId ? ledgerOf(ctx).entry(x.glEntryId) : null
  return {
    ...summary(r, reconciledIds(ctx)),
    lines: lines.map(({ lineId: _, ...l }) => l),
    manualLines: linesOf(ctx, id).map((l) => ({ ...l, costCenterId: l.costCenterId ?? null })),
    payments: payablesOf(ctx)?.paymentsOf(id) ?? [],
    entry: entry && { entryId: entry.entryId, number: entry.number, period: entry.period },
    editable: !blockedReason(ctx, x) && !x.printedAt,
    signedOn: x.signedOn, deliveredOn: x.deliveredOn, receivedBy: x.receivedBy, cashed: x.cashed,
  }
}
