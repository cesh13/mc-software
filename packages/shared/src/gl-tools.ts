// Entry search by amount and number changes (legacy "Consultar Montos",
// "Cambiar número a un comprobante" and "Cambiar número a una cuenta"). Browser-safe.
import { z } from 'zod'
import { isIsoDate } from './period.js'
import type { Money } from './money.js'
import type { GlEntrySource, GlEntryStatus } from './gl.js'
import { ACCOUNT_CODE_MAX } from './coa.js'

const date = z.string().refine(isIsoDate, 'Fecha inválida (AAAA-MM-DD).')
const amount = z.string().trim().regex(/^\d{1,13}(\.\d{1,2})?$/, 'Monto inválido.')
const flag = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1')

export const AMOUNT_SEARCH_LIMIT = 500
export const amountSearchQuery = z.object({
  amount,
  // Upper bound; omitted = exactly `amount`.
  amountTo: amount.optional(),
  from: date.optional(),
  to: date.optional(),
  // linea = one line carries the amount; total = the whole entry adds up to it.
  scope: z.enum(['linea', 'total']).default('linea'),
  side: z.enum(['ambos', 'cargo', 'abono']).default('ambos'),
  accountId: z.string().trim().min(1).optional(),
  includeVoided: flag.optional(),
})
export type AmountSearchQuery = z.input<typeof amountSearchQuery>
export type AmountHit = {
  entryId: string; period: string; date: string; entryTypeCode: string; number: string; concept: string
  status: GlEntryStatus; source: GlEntrySource; isActive: boolean
  // null when the search is by entry total.
  lineNo: number | null; accountCode: string | null; accountName: string | null
  costCenterCode: string | null; detail: string | null
  debit: Money; credit: Money
}
export type AmountSearchResult = { hits: AmountHit[]; truncated: boolean }

export const CHANGE_REASON_MIN = 5
const reason = z.string().trim()
  .min(CHANGE_REASON_MIN, `Escriba el motivo (al menos ${CHANGE_REASON_MIN} caracteres).`)
  .max(200, 'El motivo admite hasta 200 caracteres.')

export const renumberEntryInput = z.object({
  number: z.string().trim().regex(/^\d{1,10}$/, 'Número inválido.'),
  reason,
})
export type RenumberEntryInput = z.input<typeof renumberEntryInput>

export const recodeAccountInput = z.object({
  code: z.string().trim().min(1, 'El código es obligatorio.')
    .max(ACCOUNT_CODE_MAX, `El código admite hasta ${ACCOUNT_CODE_MAX} caracteres.`),
  // Sub-accounts whose code starts with the old one get the new prefix.
  includeChildren: z.boolean().default(false),
  reason,
})
export type RecodeAccountInput = z.input<typeof recodeAccountInput>
