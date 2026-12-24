import { and, eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  compareMoney, isZeroMoney, toMoney, type ArDocKind, type ArDocument, type ChargeRequest, type manualDocumentInput, type ReceivableRef,
} from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { arDocuments as d, arReceipts as r } from '../schema.js'
import { ptyPartiesRef as p } from '../refs.js'
import { assertAccount, auditIn, fail, inTx, nextNumber, partiesOf, periodsOf, settingsOf, MODULE, type Ctx } from '../lib/context.js'
import { applyCredit, documentRow, liveApplications, receiptRow, release } from './applications.js'
import { applied, documentsAt, isDebit, openAmount, type DocRow } from './balances.js'
import { postEntry, voidDate, voidEntry } from './posting.js'
import { insertReceipt, undoReceipt } from './receipts.js'
import { accountFor, termsOf } from './terms.js'

export function findBySource(ctx: Ctx, ref: ReceivableRef): DocRow | null {
  return ctx.db.select().from(d).where(and(
    eq(d.empresaId, ctx.empresaId), eq(d.source, ref.source), eq(d.sourceRef, ref.sourceRef), eq(d.status, 'vigente'),
  )).get() ?? null
}
const receiptOfSale = (ctx: Ctx, ref: ReceivableRef) =>
  ctx.db.select().from(r).where(and(eq(r.empresaId, ctx.empresaId), eq(r.source, ref.source), eq(r.sourceRef, ref.sourceRef), eq(r.status, 'vigente'))).get() ?? null

// Contract `receivables.createCharge`: inside the sale's transaction. It does not post.
export function createCharge(ctx: Ctx, req: ChargeRequest) {
  const existing = findBySource(ctx, req)
  if (existing) {
    if (existing.partyId !== req.partyId || existing.total !== toMoney(req.total) || existing.kind !== req.kind) {
      throw fail('La venta ya tiene un cargo con otros datos.', 'already_posted')
    }
    return { arDocumentId: existing.id, receiptId: receiptOfSale(ctx, req)?.id ?? null }
  }
  if (!partiesOf(ctx).get(ctx.db, req.partyId)) throw fail('El cliente no existe.', 'party_invalid', 400)
  periodsOf(ctx).assertOpen(req.date, ['ar'])
  const id = newId()
  const now = nowIso()
  ctx.db.insert(d).values({
    id, empresaId: ctx.empresaId, kind: req.kind, source: req.source, sourceRef: req.sourceRef, taxKind: req.taxKind, partyId: req.partyId,
    number: req.number, date: req.date, dueDate: req.dueDate, total: toMoney(req.total), entryId: req.entryId ?? null,
    salespersonId: req.salespersonId ?? termsOf(ctx, req.partyId).salespersonId, createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  let receiptId: string | null = null
  if (req.cash && !isZeroMoney(req.total)) {
    // Cash and checks go to the till; cards and transfers, to their own account.
    const till = req.cash.code === '01' || req.cash.code === '04'
    receiptId = insertReceipt(ctx, {
      partyId: req.partyId, date: req.date, form: till ? 'EF' : 'TR', amount: req.total,
      accountId: till ? null : settingsOf(ctx).get<string | null>(MODULE, 'electronicAccountId'),
      bank: null, checkNumber: null, checkDate: null, reference: req.cash.reference, collectorId: null, notes: `Venta de contado ${req.number}`,
      source: 'ventas', sourceRef: req.sourceRef,
    })
    applyCredit(ctx, { type: 'receipt', row: receiptRow(ctx, receiptId) }, req.date, [{ documentId: id, amount: req.total }])
  }
  if (req.kind === 'credit_note' && req.appliesToSourceRef) applyToOriginal(ctx, id, req)
  auditIn(ctx, 'crear', 'documento_cxc', id, { via: 'ventas', number: req.number, total: req.total, cash: !!req.cash })
  return { arDocumentId: id, receiptId }
}

// A credit note pays its own invoice first; the rest stays in the customer's favour.
function applyToOriginal(ctx: Ctx, id: string, req: ChargeRequest): void {
  const original = findBySource(ctx, { source: 'ventas', sourceRef: req.appliesToSourceRef! })
  if (!original) return
  const open = openAmount(original, applied(ctx))
  const amount = compareMoney(open, req.total) < 0 ? open : toMoney(req.total)
  if (!isZeroMoney(amount)) applyCredit(ctx, { type: 'document', row: documentRow(ctx, id) }, req.date, [{ documentId: original.id, amount }])
}

function undoDocument(ctx: Ctx, doc: DocRow, reason: string): void {
  const by = isDebit(doc.kind) ? { documentId: doc.id } : { creditId: doc.id }
  if (isDebit(doc.kind) && liveApplications(ctx, by).length) {
    throw fail(`El documento ${doc.number} ya tiene cobros o notas aplicadas. Quítelos primero.`, 'has_applications')
  }
  const on = voidDate(ctx, doc.date)
  release(ctx, by, on)
  ctx.db.update(d).set({ status: 'anulado', voidedOn: on, voidReason: reason, updatedAt: nowIso() }).where(eq(d.id, doc.id)).run()
}

export function voidCharge(ctx: Ctx, ref: ReceivableRef, reason: string): void {
  const doc = findBySource(ctx, ref)
  if (!doc) return
  const receipt = receiptOfSale(ctx, ref)
  if (receipt) undoReceipt(ctx, receipt.id, reason)
  undoDocument(ctx, doc, reason)
  auditIn(ctx, 'anular', 'documento_cxc', doc.id, { via: 'ventas', reason })
}

// Internal charge (C6) or credit (A5), with its own entry.
export function createManual(ctx: Ctx, input: z.output<typeof manualDocumentInput>): string {
  const party = partiesOf(ctx).get(ctx.db, input.partyId)
  if (!party?.isCustomer || !party.isActive) throw fail('El cliente no existe o está inactivo.', 'party_invalid', 400)
  assertAccount(ctx, input.counterAccountId)
  if (input.dueDate && input.dueDate < input.date) throw fail('El vencimiento no puede ser anterior a la fecha.', 'invalid_date', 400)
  return inTx(ctx, (tx) => {
    periodsOf(tx).assertOpen(input.date, ['ar'])
    const id = newId()
    const now = nowIso()
    const number = nextNumber(tx, input.kind)
    const total = toMoney(input.total)
    const customer = { accountId: accountFor(tx, input.partyId), amount: total }
    const counter = { accountId: input.counterAccountId, amount: total }
    const [debit, credit] = input.kind === 'charge' ? [customer, counter] : [counter, customer]
    const entryId = postEntry(tx, id, input.date, `${input.kind === 'charge' ? 'Cargo' : 'Abono'} ${number} ${party.name}: ${input.concept}`, [debit], [credit])
    tx.db.insert(d).values({
      id, empresaId: tx.empresaId, kind: input.kind, source: 'manual', partyId: input.partyId, number, date: input.date,
      dueDate: input.kind === 'charge' ? input.dueDate ?? input.date : null, total, concept: input.concept, counterAccountId: input.counterAccountId,
      entryId, createdBy: tx.userId, createdAt: now, updatedAt: now,
    }).run()
    if (input.kind === 'credit') applyCredit(tx, { type: 'document', row: documentRow(tx, id) }, input.date, input.applications)
    auditIn(tx, 'crear', 'documento_cxc', id, input)
    return id
  })
}

export function voidManual(ctx: Ctx, id: string, reason: string): void {
  const doc = documentRow(ctx, id)
  if (doc.source === 'ventas') throw fail('Este documento viene de una venta: anule la venta.', 'document_from_sale')
  if (doc.status !== 'vigente') throw fail('El documento ya está anulado.', 'already_void')
  inTx(ctx, (tx) => {
    undoDocument(tx, doc, reason)
    voidEntry(tx, id, voidDate(tx, doc.date), reason)
    auditIn(tx, 'anular', 'documento_cxc', id, { reason })
  })
}

// Open documents of a customer (or of everyone) with their balance.
export function listDocuments(ctx: Ctx, q: { partyId?: string; at?: string; all?: boolean; kind?: ArDocKind }): ArDocument[] {
  const names = new Map(ctx.db.select({ id: p.id, name: p.name }).from(p).where(eq(p.empresaId, ctx.empresaId)).all().map((x) => [x.id, x.name]))
  const used = applied(ctx, q.at)
  return documentsAt(ctx, q.partyId, q.at).filter((x) => !q.kind || x.kind === q.kind).map((x): ArDocument => ({
    id: x.id, kind: x.kind, number: x.number, date: x.date, dueDate: x.dueDate, partyId: x.partyId, partyName: names.get(x.partyId) ?? '',
    total: x.total, balance: openAmount(x, used), concept: x.concept, source: x.source, sourceRef: x.sourceRef, status: x.status,
  })).filter((x) => q.all || !isZeroMoney(x.balance))
}
