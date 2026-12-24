import { eq } from 'drizzle-orm'
import { BNK_TYPE_KIND_LABELS, isZeroMoney, type bankDocumentInput } from '@accounting/shared'
import { auditIn, inTx, newId, nowIso, periodsOf, RuleError, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { bnkDocumentLines as l, bnkDocuments as d } from '../schema.js'
import { ptyPartiesRef as party } from '../refs.js'
import { bankAccounts, transactionTypes } from './catalogs.js'
import { docRow, numberKey, payablesOf } from './common.js'
import { postEntry, reference, type ManualLine } from './document-entry.js'
import { assertFreeNumber, takeNumber } from './document-number.js'
import { assertChangeable } from './document-state.js'

type Input = z.output<typeof bankDocumentInput>
const fail = (message: string, status: 400 | 409, code: string) => new RuleError(message, status, code)

function check(ctx: Ctx, input: Input) {
  const account = bankAccounts.row(ctx, input.accountId)
  const type = transactionTypes.get(ctx, input.typeId)
  if (!account.isActive) throw fail(`La cuenta ${account.code} está inactiva.`, 409, 'account_inactive')
  if (!type.isActive) throw fail(`El tipo ${type.code} está inactivo.`, 409, 'type_inactive')
  if (input.date <= account.openingDate) throw fail('La fecha debe ser posterior a la del saldo inicial de la cuenta.', 400, 'date_before_opening')
  periodsOf(ctx).assertOpen(input.date, ['banking', 'gl'])
  if (type.kind === 'check' && !input.payeeName) throw fail('Escriba a nombre de quién va el cheque.', 400, 'payee_required')
  if (input.partyId && !ctx.db.select({ id: party.id }).from(party).where(eq(party.id, input.partyId)).get()) {
    throw fail('El proveedor o cliente no existe.', 400, 'party_invalid')
  }
  if (input.postDatedFor && (type.kind !== 'check' || input.postDatedFor <= input.date)) {
    throw fail('La fecha de cobro solo se usa en cheques y debe ser posterior a la del documento.', 400, 'post_dated_invalid')
  }
  if (type.direction === 'in' && (input.payments.length || !isZeroMoney(input.liofAmount) || input.destAccountId)) {
    throw fail('Un movimiento de entrada no lleva pagos a proveedores, impuesto ni cuenta de destino.', 400, 'not_for_income')
  }
  if (input.destAccountId) checkDestination(ctx, input, type.kind)
  if (input.payments.length && !input.partyId) throw fail('Elija el proveedor de los documentos que paga.', 400, 'party_required')
  return { account, type }
}

function checkDestination(ctx: Ctx, input: Input, kind: string): void {
  const dest = bankAccounts.row(ctx, input.destAccountId!)
  if (kind !== 'transfer') throw fail(`La cuenta de destino solo se usa en una ${BNK_TYPE_KIND_LABELS.transfer.toLowerCase()}.`, 400, 'dest_invalid')
  if (dest.id === input.accountId) throw fail('La cuenta de destino debe ser distinta de la de origen.', 400, 'dest_invalid')
  if (!dest.isActive) throw fail(`La cuenta ${dest.code} está inactiva.`, 409, 'account_inactive')
  if (input.date <= dest.openingDate) throw fail('La fecha debe ser posterior a la del saldo inicial de la cuenta de destino.', 400, 'date_before_opening')
  if (input.payments.length) throw fail('Una transferencia entre cuentas propias no paga documentos.', 400, 'dest_invalid')
}

function saveLines(ctx: Ctx, documentId: string, lines: ManualLine[]): void {
  ctx.db.delete(l).where(eq(l.documentId, documentId)).run()
  lines.forEach((x, i) => ctx.db.insert(l).values({
    id: newId(), documentId, lineNo: i + 1, accountId: x.accountId, costCenterId: x.costCenterId ?? null,
    detail: x.detail, debit: x.debit, credit: x.credit,
  }).run())
}

// Pays the supplier's documents and posts the entry; both in the caller's transaction.
function settle(ctx: Ctx, id: string, typeCode: string, input: Pick<Input, 'payments' | 'lines'>, replace: boolean): void {
  const doc = docRow(ctx, id)
  let debits: { accountId: string; amount: string }[] = []
  if (input.payments.length) {
    const payables = payablesOf(ctx)
    if (!payables) throw fail('Cuentas por pagar no está activo en esta empresa: escriba la contrapartida.', 409, 'service_unavailable')
    debits = payables.applyPayment({
      bankDocumentId: id, partyId: doc.partyId!, date: doc.date, reference: reference(doc, typeCode), applications: input.payments,
    })
  }
  const entry = postEntry(ctx, doc, input.lines, debits, replace)
  // Posted here, an imported document is one of ours, and its old ledger line is gone.
  ctx.db.update(d).set({ glEntryId: entry.entryId, origin: 'bancos', glLineId: null }).where(eq(d.id, id)).run()
}

const fieldsOf = (input: Input) => ({
  date: input.date, period: input.date.slice(0, 7), amount: input.amount, liofAmount: input.liofAmount,
  payeeName: input.payeeName ?? null, concept: input.concept, partyId: input.partyId ?? null,
  destAccountId: input.destAccountId ?? null, postDatedFor: input.postDatedFor ?? null,
})

export function createDocument(ctx: Ctx, input: Input): string {
  return inTx(ctx, (tx) => {
    const { type } = check(tx, input)
    const id = newId()
    const now = nowIso()
    const number = takeNumber(tx, { accountId: input.accountId, typeId: type.id, kind: type.kind, period: input.date.slice(0, 7) }, input.number)
    tx.db.insert(d).values({
      ...fieldsOf(input), id, empresaId: tx.empresaId, accountId: input.accountId, typeId: type.id, kind: type.kind,
      direction: type.direction, number, numberKey: numberKey(number), status: 'issued', origin: 'bancos', ownsEntry: true,
      createdBy: tx.userId, createdAt: now, updatedAt: now,
    }).run()
    saveLines(tx, id, input.lines)
    settle(tx, id, type.code, input, false)
    auditIn(tx, 'crear', 'documento_bancario', id, { type: type.code, number, date: input.date, amount: input.amount })
    return id
  })
}

// Corrects a document in place: same account and type, same entry.
export function updateDocument(ctx: Ctx, id: string, input: Input): void {
  inTx(ctx, (tx) => {
    const before = docRow(tx, id)
    assertChangeable(tx, before)
    if (before.printedAt) throw fail('El cheque ya fue impreso: anúlelo y emita otro.', 409, 'document_printed')
    if (input.accountId !== before.accountId || input.typeId !== before.typeId) {
      throw fail('No se puede cambiar la cuenta ni la operación: anule el documento y emita otro.', 409, 'document_identity')
    }
    const { type } = check(tx, input)
    periodsOf(tx).assertOpen(before.date, ['banking', 'gl'])
    const number = input.number?.trim() || before.number
    if (numberKey(number) !== before.numberKey && before.kind === 'check') {
      throw fail('Para cambiar el número de un cheque use "Cambiar número".', 409, 'number_change')
    }
    assertFreeNumber(tx, { ...before, kind: before.kind, period: input.date.slice(0, 7) }, number, id)
    tx.db.update(d).set({ ...fieldsOf(input), number, numberKey: numberKey(number), updatedAt: nowIso() }).where(eq(d.id, id)).run()
    payablesOf(tx)?.reversePayment(id, null)
    saveLines(tx, id, input.lines)
    settle(tx, id, type.code, input, true)
    auditIn(tx, 'modificar', 'documento_bancario', id, { before, after: input })
  })
}

// The paper had another number (legacy "Cambiar número"). Allowed on printed cheques.
export function changeNumber(ctx: Ctx, id: string, number: string): void {
  inTx(ctx, (tx) => {
    const before = docRow(tx, id)
    assertChangeable(tx, before)
    periodsOf(tx).assertOpen(before.date, ['banking', 'gl'])
    assertFreeNumber(tx, before, number, id)
    const payables = payablesOf(tx)
    const payments = payables?.paymentsOf(id).map((p) => ({ documentId: p.documentId, amount: p.amount })) ?? []
    tx.db.update(d).set({ number, numberKey: numberKey(number), updatedAt: nowIso() }).where(eq(d.id, id)).run()
    payables?.reversePayment(id, null)
    settle(tx, id, transactionTypes.get(tx, before.typeId).code, { payments, lines: linesOf(tx, id) }, true)
    auditIn(tx, 'cambiar_numero', 'documento_bancario', id, { before: before.number, after: number })
  })
}

export function linesOf(ctx: Ctx, documentId: string): ManualLine[] {
  return ctx.db.select({ accountId: l.accountId, costCenterId: l.costCenterId, detail: l.detail, debit: l.debit, credit: l.credit })
    .from(l).where(eq(l.documentId, documentId)).orderBy(l.lineNo).all()
}

