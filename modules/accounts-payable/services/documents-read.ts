import { and, asc, desc, eq, gte, inArray, like, lte, or } from 'drizzle-orm'
import {
  compareMoney, type ApDocument, type apDocumentQuery, type ApDocumentSummary, type ApMovement,
} from '@accounting/shared'
import { accountNames, notFound, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { ptyPartiesRef as party } from '../refs.js'
import { apDocuments as d, apDocumentTypes as t, apQuedanDocuments as qd, apQuedans as q, apStockLines as s } from '../schema.js'
import { balancesAt, paymentLines } from './balances.js'
import { docRow, ledgerOf, payableAccountOf, type DocRow } from './common.js'
import { lockedReason } from './documents-write.js'
import { costLinesOf, documentEntry, stockLinesOf } from './entry-lines.js'
import { batchRow } from './provisions.js'

function select(ctx: Ctx) {
  return ctx.db.select({ doc: d, partyCode: party.code, partyName: party.name, typeCode: t.code, typeName: t.name })
    .from(d).innerJoin(party, eq(party.id, d.partyId)).innerJoin(t, eq(t.id, d.typeId))
}
type Joined = ReturnType<ReturnType<typeof select>['all']>[number]

export function summaries(ctx: Ctx, rows: Joined[], at?: string): ApDocumentSummary[] {
  const balances = balancesAt(ctx, rows.map((r) => r.doc), at)
  const quedans = new Map(ctx.db.select({ doc: qd.documentId, id: q.id, number: q.number }).from(qd)
    .innerJoin(q, eq(q.id, qd.quedanId)).where(and(eq(q.empresaId, ctx.empresaId), eq(q.status, 'open'))).all().map((x) => [x.doc, x]))
  const targets = [...new Set(rows.map((r) => r.doc.appliesToId).filter((x) => x !== null))]
  const numbers = new Map(targets.length
    ? ctx.db.select({ id: d.id, number: d.number }).from(d).where(eq(d.empresaId, ctx.empresaId)).all().map((x) => [x.id, x.number]) : [])
  const withStock = new Set(ctx.db.selectDistinct({ id: s.documentId }).from(s).all().map((x) => x.id))
  return rows.map(({ doc: x, partyCode, partyName, typeCode, typeName }) => ({
    id: x.id, partyId: x.partyId, partyCode, partyName, typeId: x.typeId, typeCode, typeName, effect: x.effect, isNote: x.isNote,
    number: x.number, appliesToId: x.appliesToId, appliesToNumber: x.appliesToId ? numbers.get(x.appliesToId) ?? null : null,
    issueDate: x.issueDate, receivedDate: x.receivedDate, dueDate: x.dueDate,
    taxable: x.taxable, exempt: x.exempt, vat: x.vat, vatWithheld: x.vatWithheld, vatPerceived: x.vatPerceived,
    incomeTax: x.incomeTax, otherCharge: x.otherCharge, total: x.total, ...balances.get(x.id)!,
    posted: !!x.provisionId || x.isOpening, isOpening: x.isOpening, hasStock: withStock.has(x.id),
    quedanId: quedans.get(x.id)?.id ?? null, quedanNumber: quedans.get(x.id)?.number ?? null,
    status: x.status, voidReason: x.voidReason, reversedOn: x.reversedOn,
  }))
}

export function listDocuments(ctx: Ctx, f: z.output<typeof apDocumentQuery>, today: string): ApDocumentSummary[] {
  const text = f.q ? `%${f.q}%` : null
  const rows = select(ctx).where(and(
    eq(d.empresaId, ctx.empresaId),
    f.partyId ? eq(d.partyId, f.partyId) : undefined, f.typeId ? eq(d.typeId, f.typeId) : undefined,
    f.from ? gte(d.receivedDate, f.from) : undefined, f.to ? lte(d.receivedDate, f.to) : undefined,
    f.dueFrom ? gte(d.dueDate, f.dueFrom) : undefined, f.dueTo ? lte(d.dueDate, f.dueTo) : undefined,
    f.view === 'all' ? undefined : eq(d.status, 'open'),
    text ? or(like(d.number, text), like(party.name, text), like(d.notes, text), like(d.orderNo, text)) : undefined,
  )).orderBy(desc(d.receivedDate), asc(party.name), asc(d.number)).all()
  const list = summaries(ctx, rows)
  if (f.view === 'unposted') return list.filter((x) => !x.posted)
  if (f.view === 'open') return list.filter((x) => compareMoney(x.balance, 0) !== 0)
  if (f.view === 'overdue') return list.filter((x) => compareMoney(x.balance, 0) > 0 && x.dueDate < today)
  return list
}

export const summariesOf = (ctx: Ctx, ids: string[]) =>
  ids.length ? summaries(ctx, select(ctx).where(and(eq(d.empresaId, ctx.empresaId), inArray(d.id, ids))).orderBy(asc(d.issueDate)).all()) : []

export function movementsOf(ctx: Ctx, doc: DocRow): ApMovement[] {
  const notes = ctx.db.select({ doc: d, code: t.code }).from(d).innerJoin(t, eq(t.id, d.typeId))
    .where(and(eq(d.appliesToId, doc.id), eq(d.status, 'open'))).all()
    .map(({ doc: n, code }): ApMovement => ({
      kind: 'note', id: n.id, date: n.receivedDate, reference: `${code} ${n.number}`, reason: n.notes, effect: n.effect, amount: n.total, manual: false,
    }))
  const payments = paymentLines(ctx, doc.id).filter((x) => x.status === 'open').map((x): ApMovement => ({
    kind: 'payment', id: x.id, date: x.date, reference: x.reference, reason: x.reason, effect: 'decrease', amount: x.amount, manual: x.source === 'manual',
  }))
  return [...notes, ...payments].sort((a, b) => a.date.localeCompare(b.date))
}

export function getDocument(ctx: Ctx, id: string): ApDocument {
  const r = select(ctx).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!r) throw notFound('El comprobante')
  const doc = docRow(ctx, id)
  const names = accountNames(ctx)
  const name = (accountId: string | null) => (accountId && names.get(accountId)) || { code: '', name: 'Falta configurar la cuenta' }
  const batch = doc.provisionId ? batchRow(ctx, doc.provisionId) : null
  const entry = batch?.glEntryId ? ledgerOf(ctx).entry(batch.glEntryId) : null
  const account = doc.payableAccountId ?? payableAccountOf(ctx, doc.partyId)
  return {
    ...summaries(ctx, [r])[0]!,
    taxPeriod: doc.taxPeriod, orderNo: doc.orderNo, withholdingNo: doc.withholdingNo, notes: doc.notes,
    generationCode: doc.generationCode, controlNo: doc.controlNo, seal: doc.seal,
    costLines: costLinesOf(ctx, id).map((l) => ({
      accountId: l.accountId, accountCode: name(l.accountId).code, accountName: name(l.accountId).name,
      costCenterId: l.costCenterId, detail: l.detail, amount: l.amount,
    })),
    stockLines: stockLinesOf(ctx, id).map((l) => ({
      itemId: l.itemId, warehouseId: l.warehouseId, quantity: l.quantity, total: l.total, lotNo: l.lotNo, expiresOn: l.expiresOn,
    })),
    entryLines: doc.isOpening ? [] : documentEntry(ctx, { ...doc, payableAccountId: account }, false).map((l) => ({
      accountId: l.accountId, accountCode: name(l.accountId).code, accountName: name(l.accountId).name,
      detail: l.detail ?? '', debit: l.debit, credit: l.credit,
    })),
    entry: entry && { entryId: entry.entryId, number: entry.number, period: entry.period },
    batchId: doc.provisionId, movements: movementsOf(ctx, doc), editable: !lockedReason(ctx, doc),
  }
}
