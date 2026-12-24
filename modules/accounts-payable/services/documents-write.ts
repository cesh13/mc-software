import { eq } from 'drizzle-orm'
import {
  addMoney, compareMoney, isZeroMoney, purchaseCost, purchaseDueDate, purchaseTotal, type apDocumentInput,
} from '@accounting/shared'
import { assertAccount, auditIn, inTx, isUniqueViolation, newId, nowIso, periodsOf, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { apCostLines as c, apDocuments as d, apStockLines as s } from '../schema.js'
import { balanceOf, liveMovements } from './balances.js'
import { documentTypes } from './catalogs.js'
import { docRow, fail, numberKey, reversalDate, setting, stockOf, supplierRow, termsOf, type DocRow } from './common.js'
import { stockLinesOf } from './entry-lines.js'
import { batchRow, postBatch, voidBatch } from './provisions.js'
import { registerTax, voidTax } from './tax-entry.js'

type Input = z.output<typeof apDocumentInput>

function check(ctx: Ctx, input: Input, before?: DocRow) {
  const supplier = supplierRow(ctx, input.partyId)
  if (!supplier.isSupplier) throw fail(`${supplier.name} no está marcado como proveedor.`, 400, 'not_supplier')
  if (!supplier.isActive && !before) throw fail(`El proveedor ${supplier.name} está inactivo.`, 409, 'supplier_inactive')
  const type = documentTypes.get(ctx, input.typeId)
  if (!type.isActive && type.id !== before?.typeId) throw fail(`El tipo ${type.code} está inactivo.`, 409, 'type_inactive')
  periodsOf(ctx).assertOpen(input.receivedDate, ['ap'])
  const terms = termsOf(ctx, input.partyId)
  const dueDate = input.dueDate ?? purchaseDueDate(input.receivedDate, terms?.creditDays ?? 0, setting<boolean>(ctx, 'dueOnFriday'))
  if (dueDate < input.issueDate) throw fail('El vencimiento no puede ser anterior a la fecha del comprobante.', 400, 'due_invalid')
  const total = purchaseTotal(input)
  if (compareMoney(total, 0) <= 0) throw fail('El total del comprobante debe ser mayor que cero.', 400, 'total_invalid')

  const cost = purchaseCost(input)
  const stock = addMoney(...input.stockLines.map((l) => l.total))
  let costLines = input.costLines.filter((l) => !isZeroMoney(l.amount))
  if (!costLines.length && !input.stockLines.length && terms?.expenseAccountId && !isZeroMoney(cost)) {
    costLines = [{ accountId: terms.expenseAccountId, costCenterId: null, detail: '', amount: cost }]
  }
  for (const l of costLines) assertAccount(ctx, l.accountId, 'cuenta de costo o gasto')
  const spread = addMoney(stock, ...costLines.map((l) => l.amount))
  if ((costLines.length || input.stockLines.length) && spread !== cost) {
    throw fail(`La distribución suma ${spread} y el comprobante ${cost} (gravado, exento y otros cargos).`, 409, 'costs_unbalanced')
  }
  if (input.stockLines.length) {
    if (type.isNote) throw fail('Una nota no ingresa mercadería.', 400, 'stock_in_note')
    if (input.isOpening) throw fail('Un saldo inicial no ingresa mercadería.', 400, 'stock_in_opening')
    if (!stockOf(ctx)) throw fail('Inventario no está activo en esta empresa.', 409, 'service_unavailable')
  }
  if (type.isNote) checkNote(ctx, input, type.effect, total, before)
  else if (input.appliesToId) throw fail('Solo una nota se aplica a otro comprobante.', 400, 'not_a_note')
  return { type, dueDate, total, costLines }
}

function checkNote(ctx: Ctx, input: Input, effect: string, total: string, before?: DocRow): void {
  if (!input.appliesToId) throw fail('Elija el comprobante al que se aplica la nota.', 400, 'note_target_required')
  const target = docRow(ctx, input.appliesToId)
  if (target.isNote || target.status !== 'open' || target.partyId !== input.partyId) {
    throw fail('La nota debe aplicarse a un comprobante vigente del mismo proveedor.', 409, 'note_target_invalid')
  }
  // The note being modified is still inside the balance of its target.
  const own = before && before.appliesToId === target.id ? before.total : 0
  if (effect === 'decrease' && compareMoney(total, addMoney(balanceOf(ctx, target).balance, own)) > 0) {
    throw fail(`La nota es mayor que el saldo del comprobante (${addMoney(balanceOf(ctx, target).balance, own)}).`, 409, 'exceeds_balance')
  }
}

const fieldsOf = (input: Input, x: ReturnType<typeof check>) => ({
  typeId: x.type.id, effect: x.type.effect, isNote: x.type.isNote, partyId: input.partyId,
  number: input.number, numberKey: numberKey(input.number), appliesToId: x.type.isNote ? input.appliesToId! : null,
  issueDate: input.issueDate, receivedDate: input.receivedDate, dueDate: x.dueDate, taxPeriod: input.taxPeriod ?? null,
  taxable: input.taxable, exempt: input.exempt, vat: input.vat, vatWithheld: input.vatWithheld, vatPerceived: input.vatPerceived,
  incomeTax: input.incomeTax, otherCharge: input.otherCharge, total: x.total,
  orderNo: input.orderNo ?? null, withholdingNo: input.withholdingNo ?? null, notes: input.notes ?? null,
  generationCode: input.generationCode ?? null, controlNo: input.controlNo ?? null, seal: input.seal ?? null,
  isOpening: input.isOpening, updatedAt: nowIso(),
})

function saveLines(ctx: Ctx, id: string, input: Input, costLines: Input['costLines']): void {
  ctx.db.delete(c).where(eq(c.documentId, id)).run()
  ctx.db.delete(s).where(eq(s.documentId, id)).run()
  costLines.forEach((l, i) => ctx.db.insert(c).values({
    id: newId(), documentId: id, lineNo: i + 1, accountId: l.accountId, costCenterId: l.costCenterId ?? null, detail: l.detail, amount: l.amount,
  }).run())
  input.stockLines.forEach((l, i) => ctx.db.insert(s).values({
    ...l, id: newId(), documentId: id, lineNo: i + 1, lotNo: l.lotNo ?? null, expiresOn: l.expiresOn ?? null,
  }).run())
}

function write<T>(input: Input, fn: () => T): T {
  try { return fn() } catch (e) {
    if (isUniqueViolation(e)) throw fail(`El comprobante ${input.number} de este proveedor ya fue ingresado.`, 409, 'document_duplicate')
    throw e
  }
}

// VAT book, goods and entry of a saved document, in the same transaction.
function finish(ctx: Ctx, id: string, input: Input): void {
  registerTax(ctx, id)
  const doc = docRow(ctx, id)
  if (input.stockLines.length) receiveGoods(ctx, doc)
  // Goods in stock need their value in the ledger the same day.
  if (!doc.isOpening && (input.post || input.stockLines.length)) postBatch(ctx, [doc], doc.receivedDate, '')
}

// One entry for the purchase: inventory moves the stock and this module posts it (MS-10).
function receiveGoods(ctx: Ctx, doc: DocRow): void {
  const movementTypeId = setting<string | null>(ctx, 'purchaseMovementTypeId')
  if (!movementTypeId) throw fail('Falta elegir el tipo de movimiento de inventario para compras (Cuentas por pagar › Configuración).', 409, 'movement_type_missing')
  stockOf(ctx)!.post({
    source: 'compras', sourceRef: doc.id, date: doc.receivedDate, movementTypeId, reference: doc.number,
    lines: stockLinesOf(ctx, doc.id).map((l) => ({
      itemId: l.itemId, warehouseId: l.warehouseId, direction: 'in' as const, quantity: l.quantity, totalCost: l.total,
      lotNo: l.lotNo, expiresOn: l.expiresOn,
    })),
  })
}

export function createDocument(ctx: Ctx, input: Input): string {
  return inTx(ctx, (tx) => {
    const x = check(tx, input)
    const id = newId()
    const fields = fieldsOf(input, x)
    write(input, () => tx.db.insert(d).values({
      ...fields, id, empresaId: tx.empresaId, status: 'open', createdBy: tx.userId, createdAt: fields.updatedAt,
    }).run())
    saveLines(tx, id, input, x.costLines)
    finish(tx, id, input)
    auditIn(tx, 'crear', 'comprobante_compra', id, { type: x.type.code, number: input.number, partyId: input.partyId, total: x.total })
    return id
  })
}

// Why a document cannot be modified, or null. One place for the screen and the writes.
export function lockedReason(ctx: Ctx, doc: DocRow): { message: string; code: string } | null {
  if (doc.status !== 'open') return { message: 'El comprobante está anulado.', code: 'document_voided' }
  const live = liveMovements(ctx, doc.id)
  if (live.payments || live.notes) return { message: 'El comprobante tiene abonos o notas aplicadas.', code: 'document_has_movements' }
  // Last: voiding a posted document is allowed, with movements it is not.
  if (doc.provisionId) return { message: 'El comprobante ya está provisionado: anule la provisión para modificarlo.', code: 'document_posted' }
  return null
}

export function updateDocument(ctx: Ctx, id: string, input: Input): void {
  inTx(ctx, (tx) => {
    const before = docRow(tx, id)
    const why = lockedReason(tx, before)
    if (why) throw fail(why.message, 409, why.code)
    periodsOf(tx).assertOpen(before.receivedDate, ['ap'])
    const x = check(tx, input, before)
    write(input, () => tx.db.update(d).set(fieldsOf(input, x)).where(eq(d.id, id)).run())
    saveLines(tx, id, input, x.costLines)
    finish(tx, id, input)
    auditIn(tx, 'modificar', 'comprobante_compra', id, { before, after: input })
  })
}

export function voidDocument(ctx: Ctx, id: string, reason: string, date?: string | null): void {
  inTx(ctx, (tx) => {
    const doc = docRow(tx, id)
    const why = lockedReason(tx, doc)
    if (why && why.code !== 'document_posted') throw fail(why.message, 409, why.code)
    const batch = doc.provisionId ? batchRow(tx, doc.provisionId) : null
    if (batch && tx.db.select({ id: d.id }).from(d).where(eq(d.provisionId, batch.id)).all().length > 1) {
      throw fail(`El comprobante está en la provisión ${batch.number} junto con otros: anule primero la provisión.`, 409, 'provision_shared')
    }
    const reversedOn = reversalDate(tx, { date: doc.receivedDate, glDate: batch?.date ?? null }, date)
    if (batch) voidBatch(tx, batch.id, reason, reversedOn)
    if (stockLinesOf(tx, id).length) {
      stockOf(tx)?.reverse({ source: 'compras', sourceRef: id }, { date: reversedOn ?? doc.receivedDate, reason })
    }
    voidTax(tx, id, reason)
    const now = nowIso()
    tx.db.update(d).set({
      status: 'voided', voidReason: reason, voidedAt: now, voidedBy: tx.userId, reversedOn, updatedAt: now,
      // Kept so that reports at a past date know where it was posted.
      provisionId: batch?.id ?? null, payableAccountId: doc.payableAccountId,
    }).where(eq(d.id, id)).run()
    auditIn(tx, 'anular', 'comprobante_compra', id, { reason, reversedOn })
  })
}
