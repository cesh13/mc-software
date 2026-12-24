// Response contracts of the VAT books, annexes and imports. Browser-safe.
import { z } from 'zod'
import { isIsoDate, isPeriod, type Period } from './period.js'
import { TAX_BOOKS, type TaxBook } from './tax.js'
import type { TaxEntryValues } from './tax-requests.js'
import type { Money } from './money.js'

const period = z.string().refine(isPeriod, 'Período inválido (AAAA-MM).')
export const taxRangeQuery = z.object({ from: period, to: period, partyId: z.string().optional() })
  .refine((q) => q.from <= q.to, 'El mes inicial debe ser anterior o igual al final.')
export const taxPeriodQuery = z.object({ period })
export const taxRatesAtQuery = z.object({ date: z.string().refine(isIsoDate, 'Fecha inválida.'), partyId: z.string().optional() })
export const taxYearQuery = z.object({ year: z.string().regex(/^\d{4}$/, 'Año inválido.') })

// A printed line. Amounts are signed: notas de crédito come negative.
export type BookRow = {
  id: string; date: string; typeCode: string; prefix: string; number: string; numberTo: string | null
  nrc: string | null; idNumber: string | null; name: string | null; period: Period
  amounts: Record<string, Money>
}
export type BookGroup = { key: string; label: string; count: number; totals: Record<string, Money> }
export type BookReport = {
  book: TaxBook; from: Period; to: Period
  columns: { key: string; label: string }[]
  rows: BookRow[]; groups: BookGroup[]; totals: Record<string, Money>
  // Both sales books: the VAT of consumidor final is calculated once on the
  // total of each month; the book of contribuyentes closes with it.
  consumerVat: { vatRate: string; gross: Money; net: Money; vat: Money } | null
}

export type TaxIssue = { entryId: string | null; document: string; message: string; blocking: boolean }
export type AnnexInfo = { id: string; label: string; detail: string }
export type AnnexResult = AnnexInfo & {
  period: Period; columns: string[]; rows: string[][]; issues: TaxIssue[]
  fileName: string; content: string; encoding: 'windows-1252' | 'utf-8'
}
export type AnnexRun = {
  id: string; annex: string; period: Period; fileName: string; rows: number; issues: number
  generatedAt: string; changed: boolean
}

export type TaxSummary = {
  period: Period
  lines: { key: string; label: string; amount: Money }[]
  estimated: Money // debit − credit − amounts already collected; negative = in favour
  gl: { label: string; book: Money; ledger: Money; difference: Money }[]
  counts: Record<TaxBook, number>
}

export type IncomeReportRow = {
  key: string; name: string; nit: string | null; dui: string | null; incomeCode: string | null
  base: Money; withheld: Money; monthsBase: Money[]; monthsWithheld: Money[]
}
export type IncomeCode = { code: string; name: string; rate: string; isActive: boolean }
export const incomeCodeInput = z.object({
  code: z.string().trim().regex(/^\d{2}$/, 'El código de ingreso lleva dos dígitos.'),
  name: z.string().trim().min(1, 'Escriba el nombre.').max(100),
  rate: z.string().regex(/^\d{1,2}(\.\d{1,4})?$/, 'Escriba un porcentaje.'),
  isActive: z.boolean().default(true),
})

// Files of the empresa's DTE, read one by one or many at once.
export const dteImportInput = z.object({
  period,
  dryRun: z.boolean().default(false),
  files: z.array(z.object({ name: z.string().max(260), document: z.unknown() })).min(1).max(500),
})
export type TaxImportRow = {
  row: number; name: string; status: 'ok' | 'repetido' | 'error'; message: string; warnings: string[]
  book: TaxBook | null; date: string | null; number: string | null; party: string | null; total: Money | null
}
export type TaxImportResult = { dryRun: boolean; accepted: number; skipped: number; failed: number; rows: TaxImportRow[] }
export type DteDraft = { values: TaxEntryValues; warnings: string[] }

// Rows pasted from a spreadsheet, without headings (legacy "Subir Libros de IVA").
export const TAX_IMPORT_COLUMNS = {
  compras: [
    'Fecha', 'Tipo doc.', 'Número', 'NRC', 'Proveedor', 'Exentas internas', 'Gravadas internas', 'IVA interno',
    'Import. exentas', 'Import. gravadas', 'IVA import.', 'Percibido', 'Retenido', 'Serie', 'Resolución',
    'Código de generación', 'Número de control',
  ],
  ventas_contribuyente: [
    'Fecha', 'Tipo doc.', 'Número', 'NRC', 'Cliente', 'Exentas', 'No sujetas', 'Gravadas', 'IVA', 'Percibido', 'Retenido',
    'Serie', 'Resolución', 'Código de generación', 'Número de control',
  ],
  ventas_consumidor: [
    'Fecha', 'Tipo doc.', 'Del número', 'Al número', 'Exentas', 'No sujetas', 'Gravadas con IVA', 'Exportaciones',
    'Serie', 'Resolución', 'Código del', 'Control del', 'Código al', 'Control al',
  ],
} as const
export type TaxImportBook = keyof typeof TAX_IMPORT_COLUMNS
export const taxImportInput = z.object({
  book: z.enum(TAX_BOOKS).exclude(['renta_retenida']),
  period,
  dryRun: z.boolean().default(false),
  rows: z.array(z.array(z.string())).min(1, 'Pegue al menos una fila.').max(5000),
})
