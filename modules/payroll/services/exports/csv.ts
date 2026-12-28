import { toMoney } from '@accounting/shared'
import { Decimal } from 'decimal.js'

export type FileDraft = { fileName: string; layout: string; rows: string[][]; separator: ',' | ';'; total: string; warnings: string[] }

// Only what a name can hold: separators and formula signs never reach the file.
export const cleanName = (v: string | null | undefined): string =>
  (v ?? '').toUpperCase().replace(/[^\p{L}\p{N} .'&]/gu, ' ').replace(/\s+/g, ' ').trim()

export const digitsOnly = (v: string | null | undefined): string => (v ?? '').replace(/\D/g, '')

// '1234.5' → '123450': the F910 file carries no decimal point.
export const cents = (v: Decimal.Value): string => new Decimal(toMoney(v)).mul(100).toFixed(0)

const cell = (v: string, sep: string) => (v.includes(sep) || v.includes('"') || v.includes('\n') ? `"${v.replace(/"/g, '""')}"` : v)
export const toCsv = (rows: string[][], sep: string): string => rows.map((r) => r.map((v) => cell(v, sep)).join(sep)).join('\r\n') + '\r\n'
