import { and, eq, ne, type SQL } from 'drizzle-orm'
import {
  TAX_BOOK_LABELS, isZeroMoney, periodLabel, periodOfDate, taxDocumentType, type TaxBook, type TaxEntrySource,
} from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { taxEntries as e } from '../schema.js'
import type { Ctx } from '../lib/context.js'

export type EntryValues = Omit<
  typeof e.$inferInsert,
  'id' | 'empresaId' | 'createdBy' | 'createdAt' | 'updatedAt' | 'status' | 'sourceModule' | 'sourceRef' | 'voidKind' | 'voidReason' | 'voidedBy' | 'voidedAt'
>

// A purchase may be booked in a later month (late registration); a sale or a
// withholding belongs to the month of its document.
export function assertPeriod(book: TaxBook, period: string, documentDate: string): void {
  const month = periodOfDate(documentDate)
  if (book === 'compras') {
    if (month > period) throw new RuleError('La fecha del documento no puede ser mayor que el mes del libro.', 400, 'date_after_period')
  } else if (month !== period) {
    throw new RuleError(`El documento es de ${periodLabel(month)}: debe ir en el libro de ese mes.`, 400, 'period_mismatch')
  }
}

export function assertContent(v: EntryValues): void {
  if (v.book === 'ventas_consumidor') return
  if (!v.partyName) throw new RuleError(`Indique el nombre del ${v.book === 'ventas_contribuyente' ? 'cliente' : 'proveedor'}.`, 400, 'party_required')
  if (v.book !== 'ventas_contribuyente' && isZeroMoney(v.total ?? '0')) throw new RuleError('Escriba al menos un monto.', 400, 'amounts_required')
}

const where = (period: string, book: TaxBook) => `en el libro de ${TAX_BOOK_LABELS[book].toLowerCase()} de ${periodLabel(period)}`

// Own numbering identifies a sale; a purchase also needs its supplier.
export function assertNotDuplicate(ctx: Ctx, v: EntryValues, source: TaxEntrySource, exceptId?: string): void {
  if (source === 'importado') return
  const live: SQL[] = [eq(e.empresaId, ctx.empresaId), eq(e.book, v.book), eq(e.status, 'activo')]
  if (exceptId) live.push(ne(e.id, exceptId))
  if (v.generationCode) {
    const hit = ctx.db.select({ period: e.period }).from(e).where(and(...live, eq(e.generationCode, v.generationCode))).get()
    if (hit) throw new RuleError(`Ese documento electrónico ya está ${where(hit.period, v.book)}.`, 409, 'duplicate')
  }
  const same = ctx.db.select().from(e)
    .where(and(...live, eq(e.documentTypeCode, v.documentTypeCode), eq(e.number, v.number))).all()
  const eqText = (a?: string | null, b?: string | null) => !!a && a === b
  const hit = same.find((r) => {
    // Two DTE with different codes are different documents.
    if (r.generationCode && v.generationCode) return false
    if (v.book === 'ventas_contribuyente' || v.book === 'ventas_consumidor') return (r.series ?? '') === (v.series ?? '')
    return eqText(r.partyId, v.partyId) || eqText(r.partyNrc, v.partyNrc) || eqText(r.partyNit, v.partyNit) || eqText(r.partyDui, v.partyDui)
  })
  if (hit) {
    const type = taxDocumentType(v.documentTypeCode)?.name ?? v.documentTypeCode
    throw new RuleError(`${type} ${v.number}: ya está ${where(hit.period, v.book)}.`, 409, 'duplicate')
  }
}
