import { and, eq } from 'drizzle-orm'
import { ZERO, type Money } from '@accounting/shared'
import {
  notFound, periodsOf, RuleError, settingsOf, type Ctx, type LedgerPosting, type Stock, type TaxBooks,
} from '@accounting/shared/server'
import { ptyPartiesRef as party } from '../refs.js'
import { apDocuments as d, apSupplierTerms as terms } from '../schema.js'

export type DocRow = typeof d.$inferSelect
export const SOURCE = 'cxp' as const

export const fail = (message: string, status: 400 | 409, code: string) => new RuleError(message, status, code)
export const ledgerOf = (ctx: Ctx) => ctx.services.require<LedgerPosting>('ledger', ctx)
// Null when the module that provides them is off for this empresa.
export const stockOf = (ctx: Ctx) => ctx.services.get<Stock>('stock', ctx)
export const taxBooksOf = (ctx: Ctx) => ctx.services.get<TaxBooks>('taxBooks', ctx)
export const setting = <T>(ctx: Ctx, key: string) => settingsOf(ctx).get<T>('ap', key)

export function docRow(ctx: Ctx, id: string): DocRow {
  const row = ctx.db.select().from(d).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El comprobante')
  return row
}

export function supplierRow(ctx: Ctx, partyId: string) {
  const row = ctx.db.select().from(party).where(and(eq(party.id, partyId), eq(party.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El proveedor')
  return row
}

export const termsOf = (ctx: Ctx, partyId: string) =>
  ctx.db.select().from(terms).where(and(eq(terms.empresaId, ctx.empresaId), eq(terms.partyId, partyId))).get()

// The supplier's own payable account, or the empresa's; null when none is set.
export const payableAccountOf = (ctx: Ctx, partyId: string): string | null =>
  termsOf(ctx, partyId)?.accountId ?? setting<string | null>(ctx, 'payableAccountId')

export function requirePayableAccount(ctx: Ctx, doc: DocRow): string {
  const id = doc.payableAccountId ?? payableAccountOf(ctx, doc.partyId)
  if (!id) {
    throw fail('El proveedor no tiene cuenta contable: asígnela en Proveedores o elija la cuenta por omisión en Configuración.', 409, 'payable_account_missing')
  }
  return id
}

// Whether something counts on a day: voided after its month was closed, it
// counts until the reversal; voided in an open month, never.
type Countable = { date: string; status: string; reversedOn: string | null }
export const countsAt = (x: Countable, at: string) =>
  x.date <= at && (x.status === 'open' || (!!x.reversedOn && x.reversedOn > at))

// Every day of the calendar: what is alive now.
export const NOW = '9999-12-31'
export const amountOr = (v: Money | null | undefined) => v ?? ZERO
export const numberKey = (n: string) => n.trim().toUpperCase().replace(/^0+(?=.)/, '')

// The day a void takes effect: null when the month is open (it never counted),
// or the date given when the month was already closed.
export function reversalDate(ctx: Ctx, own: { date: string; glDate: string | null }, date?: string | null): string | null {
  const periods = periodsOf(ctx)
  const glOpen = !own.glDate || periods.status(own.glDate, 'gl') === 'open'
  if (glOpen && (own.glDate || periods.status(own.date, 'ap') === 'open')) {
    // Ledger open and payables closed: the entry would change a closed month.
    periods.assertOpen(own.date, ['ap'])
    return null
  }
  if (!date) throw fail('El mes está cerrado: indique la fecha de la anulación, en un mes abierto.', 409, 'void_date_required')
  if (date < own.date) throw fail('La fecha de la anulación no puede ser anterior a la del registro.', 400, 'void_date_invalid')
  periods.assertOpen(date, own.glDate ? ['ap', 'gl'] : ['ap'])
  return date
}
