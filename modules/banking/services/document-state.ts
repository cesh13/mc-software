import { and, eq, ne } from 'drizzle-orm'
import { auditIn, inTx, nowIso, periodsOf, RuleError, type Ctx } from '@accounting/shared/server'
import { bnkDocuments as d, bnkReconciliationItems as ri } from '../schema.js'
import { docRow, ledgerOf, payablesOf, SOURCE, type DocRow } from './common.js'

const fail = (message: string, code: string) => new RuleError(message, 409, code)

// Why the document cannot be modified, or null. One place for the screen and the writes.
export function blockedReason(ctx: Ctx, doc: DocRow): { message: string; code: string } | null {
  if (doc.status === 'voided') return { message: 'El documento está anulado.', code: 'document_voided' }
  if (ctx.db.select({ id: ri.id }).from(ri).where(eq(ri.documentId, doc.id)).get()) {
    return { message: 'El documento ya está en una conciliación: quítelo de ella primero.', code: 'document_reconciled' }
  }
  if (doc.origin === 'enlazado') {
    return { message: 'El documento solo describe una partida que ya existía: modifíquela donde se hizo, o anule este registro.', code: 'document_linked' }
  }
  if (!doc.ownsEntry || sharesEntry(ctx, doc)) {
    return { message: 'La partida la comparten varios movimientos del sistema anterior: corríjala en Contabilidad.', code: 'entry_shared' }
  }
  return null
}

export function assertChangeable(ctx: Ctx, doc: DocRow): void {
  const why = blockedReason(ctx, doc)
  if (why) throw fail(why.message, why.code)
}

function sharesEntry(ctx: Ctx, doc: DocRow): boolean {
  if (doc.origin !== 'importado' || !doc.glEntryId) return false
  return !!ctx.db.select({ id: d.id }).from(d)
    .where(and(eq(d.glEntryId, doc.glEntryId), ne(d.id, doc.id), eq(d.status, 'issued'), eq(d.origin, 'importado'))).get()
}

// Month open: it never counted. Ledger month closed: it counts until `date`,
// when a reversal entry is posted (contratos.md §1.4).
export function voidDocument(ctx: Ctx, id: string, reason: string, date?: string | null): void {
  inTx(ctx, (tx) => {
    const doc = docRow(tx, id)
    const why = blockedReason(tx, doc)
    if (why && why.code !== 'document_linked') throw fail(why.message, why.code)
    const periods = periodsOf(tx)
    let reversedOn: string | null = null
    if (doc.origin === 'enlazado' || periods.status(doc.date, 'gl') === 'open') {
      periods.assertOpen(doc.date, ['banking'])
    } else {
      if (!date) throw fail('El mes del documento está cerrado: indique la fecha de la anulación, en un mes abierto.', 'void_date_required')
      if (date < doc.date) throw new RuleError('La fecha de la anulación no puede ser anterior a la del documento.', 400, 'void_date_invalid')
      periods.assertOpen(date, ['banking', 'gl'])
      reversedOn = date
    }
    if (doc.ownsEntry && doc.glEntryId) {
      payablesOf(tx)?.reversePayment(id, reversedOn)
      ledgerOf(tx).void({ source: SOURCE, sourceRef: id }, { date: reversedOn ?? doc.date, reason })
    }
    const now = nowIso()
    tx.db.update(d).set({ status: 'voided', voidReason: reason, voidedAt: now, voidedBy: tx.userId, reversedOn, updatedAt: now })
      .where(eq(d.id, id)).run()
    auditIn(tx, 'anular', 'documento_bancario', id, { reason, reversedOn })
  })
}
