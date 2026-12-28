import { and, eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { SaleCustomer, SaleValues, saleVoidInput } from '@accounting/shared'
import { nowIso } from '@accounting/shared/server'
import { salDocuments as d } from '../schema.js'
import { auditIn, dteOf, fail, inTx, ledgerOf, localNow, partiesOf, periodsOf, receivablesOf, SOURCE, stockOf, taxBooksOf, type Ctx } from '../lib/context.js'
import { bookOf } from './books.js'
import { anonymousBuyer, buyerOf } from './customer.js'
import { dteRequest } from './electronic.js'
import { documentRow, linesOf } from './notes.js'
import { getSeries } from './series.js'

// The reversal is dated the day of the document while its month is open; otherwise
// today, so a closed month does not change.
function voidDate(ctx: Ctx, date: string): string {
  const today = localNow().date
  try {
    periodsOf(ctx).assertOpen(date, ['sales', 'gl', 'inventory'])
    return date
  } catch {
    periodsOf(ctx).assertOpen(today, ['sales'])
    return today
  }
}

// Undoes everything the document caused. All or nothing: a check that fails at the
// end leaves nothing half reversed (unlike INV64 §9.2).
export function voidDocument(ctx: Ctx, id: string, v: z.output<typeof saleVoidInput>): void {
  const doc = documentRow(ctx, id)
  if (doc.status !== 'emitido') throw fail('El documento ya está anulado.', 'already_void')
  const notes = ctx.db.select({ number: d.number }).from(d)
    .where(and(eq(d.empresaId, ctx.empresaId), eq(d.originalId, id), eq(d.status, 'emitido'))).all()
  if (notes.length) throw fail(`El documento tiene notas vigentes (${notes.map((n) => n.number).join(', ')}). Anúlelas primero.`, 'has_notes')
  const replacement = v.replacementId ? documentRow(ctx, v.replacementId) : null
  if (replacement?.id === id) throw fail('Un documento no se reemplaza a sí mismo.', 'replacement_invalid', 400)
  const ref = { source: SOURCE, sourceRef: id }
  inTx(ctx, (tx) => {
    const date = voidDate(tx, doc.date)
    receivablesOf(tx)?.voidCharge(ref, { date, reason: v.reason })
    if (stockOf(tx).find(ref)) stockOf(tx).reverse(ref, { date, reason: v.reason })
    if (doc.entryId) ledgerOf(tx).void(ref, { date, reason: v.reason })
    const dte = dteOf(tx)
    const state = dte?.status(ref)?.state
    if (dte && state === 'aceptado') {
      dte.requestInvalidation(ref, {
        kind: v.kind, reason: v.reason, requester: v.requester ?? null, replacement: replacement && { source: SOURCE, sourceRef: replacement.id },
      })
    } else if (dte && state) dte.discard(ref, v.reason)
    // A document Hacienda never accepted did not exist for the books.
    const unsent = !!state && state !== 'aceptado'
    taxBooksOf(tx)?.void({ sourceModule: SOURCE, sourceRef: id, book: bookOf(doc.type) }, v.reason, unsent ? 'error' : 'anulado')
    const now = nowIso()
    tx.db.update(d).set({ status: 'anulado', voidReason: v.reason, voidedAt: now, voidedBy: tx.userId, updatedAt: now }).where(eq(d.id, id)).run()
    auditIn(tx, 'anular', 'venta', id, { number: doc.number, reason: v.reason, kind: v.kind, date })
  })
}

// Hacienda rejected it: takes the customer's current data and sends it again with
// the same numbers. The amounts stay as issued.
export function correctRejected(ctx: Ctx, id: string): void {
  const doc = documentRow(ctx, id)
  const dte = dteOf(ctx)
  if (!dte || doc.status !== 'emitido') throw fail('El documento no se puede corregir.', 'not_correctable')
  const party = doc.partyId ? partiesOf(ctx).fiscal(ctx.db, doc.partyId) : null
  const buyer = party ? buyerOf(party) : anonymousBuyer(JSON.parse(doc.customer) as SaleCustomer)
  const days = doc.dueDate ? Math.round((Date.parse(doc.dueDate) - Date.parse(doc.date)) / 86_400_000) : 0
  inTx(ctx, (tx) => {
    dteOf(tx)!.replace(dteRequest({
      id, type: doc.type, date: doc.date, time: doc.time, establishmentId: getSeries(tx, doc.seriesId).establishmentId, receptor: buyer.receptor,
      lines: linesOf(tx, id), totals: doc, condition: doc.condition, creditDays: days, paymentCode: doc.paymentCode, paymentRef: doc.paymentRef,
      notes: doc.notes, originalId: doc.originalId, export: doc.exportData ? JSON.parse(doc.exportData) as SaleValues['export'] : null,
    }))
    tx.db.update(d).set({ customer: JSON.stringify(buyer.snapshot), customerName: buyer.snapshot.name, updatedAt: nowIso() }).where(eq(d.id, id)).run()
    auditIn(tx, 'corregir', 'venta', id, { number: doc.number })
  })
}

// After the commit: Hacienda answers or the queue goes on alone. A network problem
// never undoes a sale already saved.
export async function sendToHacienda(ctx: Ctx, id: string): Promise<void> {
  const dte = dteOf(ctx)
  const ref = { source: SOURCE, sourceRef: id }
  const state = dte?.status(ref)?.state
  if (!dte || (state !== 'pendiente' && state !== 'invalidacion_pendiente')) return
  try {
    await dte.transmit(ref)
  } catch (e) {
    console.warn('[ventas] envío a Hacienda pendiente:', e instanceof Error ? e.message : e)
  }
}
