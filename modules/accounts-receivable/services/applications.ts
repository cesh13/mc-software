import { and, eq, isNull } from 'drizzle-orm'
import type { z } from 'zod'
import { addMoney, compareMoney, formatDmy, toMoney, type applyInput, type ArApplication, type Money } from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { arApplications as a, arDocuments as d, arReceipts as r } from '../schema.js'
import { auditIn, fail, inTx, periodsOf, today, type Ctx } from '../lib/context.js'
import { applied, isDebit, openAmount, unapplied, type DocRow, type ReceiptRow } from './balances.js'

type Credit = { type: 'receipt'; row: ReceiptRow } | { type: 'document'; row: DocRow }
type Item = { documentId: string; amount: Money }

export function documentRow(ctx: Ctx, id: string): DocRow {
  const row = ctx.db.select().from(d).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!row) throw fail('El documento no existe.', 'not_found', 404)
  return row
}
export function receiptRow(ctx: Ctx, id: string): ReceiptRow {
  const row = ctx.db.select().from(r).where(and(eq(r.id, id), eq(r.empresaId, ctx.empresaId))).get()
  if (!row) throw fail('El recibo no existe.', 'not_found', 404)
  return row
}

// Uses a receipt or a credit to pay documents of the same customer. Runs inside
// the caller's transaction.
export function applyCredit(ctx: Ctx, credit: Credit, date: string, items: Item[]): void {
  if (!items.length) return
  const { row } = credit
  if (row.status !== 'vigente' || row.voidedOn) throw fail('El saldo a favor ya no está vigente.', 'credit_void')
  if (new Set(items.map((i) => i.documentId)).size !== items.length) throw fail('Hay un documento repetido en la aplicación.', 'document_repeated', 400)
  const used = applied(ctx)
  const available = credit.type === 'receipt' ? unapplied(credit.row, used) : openAmount(credit.row, used)
  const total = addMoney(...items.map((i) => i.amount))
  if (compareMoney(total, available) > 0) throw fail(`Se quiere aplicar ${total} y solo hay ${available} disponible.`, 'over_credit')
  for (const item of items) {
    const doc = documentRow(ctx, item.documentId)
    if (!isDebit(doc.kind) || doc.status !== 'vigente') throw fail(`El documento ${doc.number} no admite cobros.`, 'document_not_open')
    if (doc.partyId !== row.partyId) throw fail(`El documento ${doc.number} es de otro cliente.`, 'other_party')
    if (date < doc.date) throw fail(`La fecha es anterior a la del documento ${doc.number} (${formatDmy(doc.date)}).`, 'date_before_document')
    const open = openAmount(doc, used)
    if (compareMoney(item.amount, open) > 0) throw fail(`El documento ${doc.number} debe ${open}; no se le puede aplicar ${toMoney(item.amount)}.`, 'over_balance')
    ctx.db.insert(a).values({
      id: newId(), empresaId: ctx.empresaId, documentId: doc.id, receiptId: credit.type === 'receipt' ? row.id : null,
      creditId: credit.type === 'document' ? row.id : null, amount: toMoney(item.amount), date, createdBy: ctx.userId, createdAt: nowIso(),
    }).run()
  }
}

export function applyExisting(ctx: Ctx, input: z.output<typeof applyInput>): void {
  const credit: Credit = input.creditType === 'receipt'
    ? { type: 'receipt', row: receiptRow(ctx, input.creditId) } : { type: 'document', row: documentRow(ctx, input.creditId) }
  if (credit.type === 'document' && isDebit(credit.row.kind)) throw fail('Ese documento no es un saldo a favor.', 'not_a_credit', 400)
  if (input.date < credit.row.date) throw fail('La fecha es anterior a la del saldo a favor.', 'date_before_document')
  inTx(ctx, (tx) => {
    periodsOf(tx).assertOpen(input.date, ['ar'])
    applyCredit(tx, credit, input.date, input.applications)
    auditIn(tx, 'aplicar', input.creditType === 'receipt' ? 'recibo' : 'documento_cxc', input.creditId, input)
  })
}

export function liveApplications(ctx: Ctx, by: { receiptId?: string; creditId?: string; documentId?: string }) {
  return ctx.db.select().from(a).where(and(
    eq(a.empresaId, ctx.empresaId), isNull(a.reversedOn),
    by.receiptId ? eq(a.receiptId, by.receiptId) : undefined, by.creditId ? eq(a.creditId, by.creditId) : undefined,
    by.documentId ? eq(a.documentId, by.documentId) : undefined,
  )).all()
}

// What was applied to a document, with the number of each receipt or credit.
export function applicationsOf(ctx: Ctx, documentId: string): ArApplication[] {
  return liveApplications(ctx, { documentId }).map((x) => {
    const number = x.receiptId ? receiptRow(ctx, x.receiptId).number : documentRow(ctx, x.creditId!).number
    return { id: x.id, date: x.date, amount: x.amount, from: x.receiptId ? 'recibo' : 'abono', number }
  })
}

// Undoes applications: the documents owe again from `date`.
export function release(ctx: Ctx, by: { receiptId?: string; creditId?: string; documentId?: string }, date: string): number {
  const rows = liveApplications(ctx, by)
  for (const x of rows) {
    // Never before it was applied, so past balances do not change.
    ctx.db.update(a).set({ reversedOn: date < x.date ? x.date : date }).where(eq(a.id, x.id)).run()
  }
  return rows.length
}

// Takes one receipt or credit off a document; the amount stays in the customer's favour.
export function releaseOne(ctx: Ctx, applicationId: string): void {
  const row = ctx.db.select().from(a).where(and(eq(a.id, applicationId), eq(a.empresaId, ctx.empresaId), isNull(a.reversedOn))).get()
  if (!row) throw fail('La aplicación no existe o ya se quitó.', 'not_found', 404)
  inTx(ctx, (tx) => {
    const date = today() < row.date ? row.date : today()
    periodsOf(tx).assertOpen(date, ['ar'])
    tx.db.update(a).set({ reversedOn: date }).where(eq(a.id, row.id)).run()
    auditIn(tx, 'quitar-aplicacion', 'documento_cxc', row.documentId, { amount: row.amount, receiptId: row.receiptId, creditId: row.creditId })
  })
}

