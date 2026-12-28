import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm'
import type { z } from 'zod'
import { formatDmy, toMoney, type Receipt, type receiptInput, type ReceiptForm } from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { arApplications as a, arDocuments as d, arReceipts as r } from '../schema.js'
import { ptyPartiesRef as p } from '../refs.js'
import { assertAccount, auditIn, fail, inTx, nextNumber, partiesOf, periodsOf, settingAccount, type Ctx } from '../lib/context.js'
import { applyCredit, receiptRow, release } from './applications.js'
import { applied, unapplied } from './balances.js'
import { postEntry, voidDate, voidEntry } from './posting.js'
import { accountFor, salesperson } from './terms.js'

type Values = z.output<typeof receiptInput>
type NewReceipt = Omit<Values, 'applications' | 'clientRef'> & { clientRef?: string; source?: 'ventas'; sourceRef?: string }

export const isPostdated = (x: { checkDate: string | null; date: string }) => !!x.checkDate && x.checkDate > x.date

// Where the money sits when it is received (legacy: caja, or cheques postfechados).
function accountOf(ctx: Ctx, v: NewReceipt): string {
  if (v.accountId) return v.accountId
  return v.form === 'CH' && isPostdated(v)
    ? settingAccount(ctx, 'checksAccountId', 'cuenta de cheques postfechados')
    : settingAccount(ctx, 'cashAccountId', 'cuenta de caja')
}

// Inserts and posts a receipt inside the caller's transaction.
export function insertReceipt(ctx: Ctx, v: NewReceipt): string {
  const party = partiesOf(ctx).get(ctx.db, v.partyId)
  if (!party?.isCustomer) throw fail('El cliente no existe.', 'party_invalid', 400)
  assertAccount(ctx, v.accountId)
  if (v.collectorId) salesperson(ctx, v.collectorId)
  periodsOf(ctx).assertOpen(v.date, ['ar'])
  const id = newId()
  const now = nowIso()
  const number = nextNumber(ctx, 'receipt')
  const row = {
    id, empresaId: ctx.empresaId, number, clientRef: v.clientRef ?? null, source: v.source ?? null, sourceRef: v.sourceRef ?? null,
    partyId: v.partyId, date: v.date, form: v.form, amount: toMoney(v.amount), accountId: accountOf(ctx, v), customerAccountId: accountFor(ctx, v.partyId),
    bank: v.bank, checkNumber: v.checkNumber, checkDate: v.checkDate, checkStatus: v.form === 'CH' ? ('cartera' as const) : null,
    collectorId: v.collectorId, reference: v.reference, notes: v.notes, createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }
  ctx.db.insert(r).values(row).run()
  postEntry(ctx, id, v.date, `Recibo ${number} ${party.name}`, [{ accountId: row.accountId, amount: row.amount }], [{ accountId: row.customerAccountId, amount: row.amount }])
  return id
}

export function createReceipt(ctx: Ctx, input: Values): string {
  if (input.clientRef) {
    const same = ctx.db.select().from(r).where(and(eq(r.empresaId, ctx.empresaId), eq(r.clientRef, input.clientRef))).get()
    if (same) return same.id // the screen sent it twice
  }
  return inTx(ctx, (tx) => {
    const id = insertReceipt(tx, input)
    applyCredit(tx, { type: 'receipt', row: receiptRow(tx, id) }, input.date, input.applications)
    auditIn(tx, 'crear', 'recibo', id, input)
    return id
  })
}

// Inside a transaction: the receipt stops counting and its documents owe again.
export function undoReceipt(ctx: Ctx, id: string, reason: string): void {
  const row = receiptRow(ctx, id)
  if (row.status !== 'vigente') throw fail('El recibo ya está anulado.', 'already_void')
  if (row.checkStatus === 'rechazado') throw fail('El cheque de este recibo fue rechazado; ya no cuenta como cobro.', 'check_rejected')
  if (row.depositId) throw fail('El recibo ya se remesó al banco. Anule primero la remesa.', 'receipt_deposited')
  const on = voidDate(ctx, row.date)
  release(ctx, { receiptId: id }, on)
  ctx.db.update(r).set({ status: 'anulado', voidedOn: on, voidReason: reason, updatedAt: nowIso() }).where(eq(r.id, id)).run()
  voidEntry(ctx, id, on, reason)
}

export function voidReceipt(ctx: Ctx, id: string, reason: string): void {
  if (receiptRow(ctx, id).source === 'ventas') throw fail('Este recibo es de una venta de contado: anule la venta.', 'receipt_from_sale')
  inTx(ctx, (tx) => {
    undoReceipt(tx, id, reason)
    auditIn(tx, 'anular', 'recibo', id, { reason })
  })
}

// The bank returned the check: the debt is open again from that day.
export function rejectCheck(ctx: Ctx, id: string, date: string, reason: string, bankAccountId: string | null): void {
  const row = receiptRow(ctx, id)
  if (row.form !== 'CH' || row.status !== 'vigente' || row.checkStatus === 'rechazado') throw fail('El recibo no tiene un cheque vigente.', 'not_a_check')
  if (date < row.date) throw fail(`La fecha no puede ser anterior a la del recibo (${formatDmy(row.date)}).`, 'invalid_date', 400)
  inTx(ctx, (tx) => {
    periodsOf(tx).assertOpen(date, ['ar'])
    release(tx, { receiptId: id }, date)
    tx.db.update(r).set({ checkStatus: 'rechazado', voidedOn: date, voidReason: reason, updatedAt: nowIso() }).where(eq(r.id, id)).run()
    postEntry(tx, `${id}:rechazo`, date, `Cheque rechazado ${row.checkNumber} ${row.bank}`,
      [{ accountId: row.customerAccountId, amount: row.amount }], [{ accountId: bankAccountId ?? row.accountId, amount: row.amount }])
    auditIn(tx, 'rechazar-cheque', 'recibo', id, { date, reason })
  })
}

export type ReceiptFilter = { from?: string; to?: string; partyId?: string; form?: ReceiptForm; pendingDeposit?: boolean }

export function listReceipts(ctx: Ctx, q: ReceiptFilter, id?: string): Receipt[] {
  const rows = ctx.db.select({ r, partyName: p.name }).from(r).innerJoin(p, eq(p.id, r.partyId)).where(and(
    eq(r.empresaId, ctx.empresaId), id ? eq(r.id, id) : undefined, q.from ? gte(r.date, q.from) : undefined, q.to ? lte(r.date, q.to) : undefined,
    q.partyId ? eq(r.partyId, q.partyId) : undefined, q.form ? eq(r.form, q.form) : undefined,
    q.pendingDeposit ? and(eq(r.status, 'vigente'), inArray(r.form, ['EF', 'CH'])) : undefined,
  )).orderBy(desc(r.date), desc(r.number)).limit(2000).all()
  const used = applied(ctx)
  const apps = rows.length
    ? ctx.db.select({ receiptId: a.receiptId, documentId: a.documentId, amount: a.amount, number: d.number, reversedOn: a.reversedOn })
      .from(a).innerJoin(d, eq(d.id, a.documentId)).where(and(eq(a.empresaId, ctx.empresaId), id ? eq(a.receiptId, id) : undefined)).all() : []
  return rows.filter(({ r: x }) => !q.pendingDeposit || (!x.depositId && x.checkStatus !== 'rechazado')).map(({ r: x, partyName }) => ({
    id: x.id, number: x.number, date: x.date, partyId: x.partyId, partyName, form: x.form, amount: x.amount,
    unapplied: x.voidedOn ? '0.00' : unapplied(x, used), bank: x.bank, checkNumber: x.checkNumber, checkDate: x.checkDate, checkStatus: x.checkStatus,
    depositId: x.depositId, reference: x.reference, notes: x.notes, status: x.status, source: x.source,
    applications: apps.filter((k) => k.receiptId === x.id && !k.reversedOn).map(({ documentId, number, amount }) => ({ documentId, number, amount })),
  }))
}
export function getReceipt(ctx: Ctx, id: string): Receipt {
  const row = listReceipts(ctx, {}, id)[0]
  if (!row) throw fail('El recibo no existe.', 'not_found', 404)
  return row
}
