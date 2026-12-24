// Import of the chart of accounts and of journal entries from CSV (legacy
// "Importar Catálogo" and "Subir Partida Contable"). The browser turns the file
// into rows; the API validates everything and saves all or nothing. Browser-safe.
import { z } from 'zod'
import { parseCsv } from './csv.js'
import type { ImportResult } from './inventory-reports.js'

export const CHART_IMPORT_MAX = 10_000
export const ENTRY_IMPORT_MAX = 20_000

const cell = z.string().max(500).default('')
// Position in the file, for messages.
const row = z.number().int().min(1)

export const CHART_COLUMNS = ['code', 'name', 'type', 'parentCode', 'isDetail', 'level', 'costCenter'] as const
const chartRow = z.object({
  row, code: cell, name: cell, type: cell, parentCode: cell, isDetail: cell, costCenter: cell,
})
export type ChartImportRow = z.input<typeof chartRow>
export const CHART_ON_EXISTING = ['error', 'omitir', 'renombrar'] as const
export const chartImportInput = z.object({
  rows: z.array(chartRow).min(1, 'El archivo no tiene filas.').max(CHART_IMPORT_MAX, `Importe hasta ${CHART_IMPORT_MAX} cuentas a la vez.`),
  onExisting: z.enum(CHART_ON_EXISTING).default('error'),
  // Blank parent: use the account with the longest code that starts this one.
  inferParent: z.boolean().default(false),
  dryRun: z.boolean().default(true),
})
export type ChartImportInput = z.input<typeof chartImportInput>

export const ENTRY_COLUMNS = [
  'entryType', 'date', 'number', 'account', 'detail', 'debit', 'credit', 'costCenter', 'concept', 'month',
] as const
const entryRow = z.object({
  row, entryType: cell, date: cell, number: cell, account: cell, detail: cell,
  debit: cell, credit: cell, costCenter: cell, concept: cell, month: cell,
})
export type EntryImportRow = z.input<typeof entryRow>
export const entryImportInput = z.object({
  rows: z.array(entryRow).min(1, 'El archivo no tiene filas.').max(ENTRY_IMPORT_MAX, `Importe hasta ${ENTRY_IMPORT_MAX} líneas a la vez.`),
  // Entries that do not balance: reject the file, or save them as drafts.
  unbalanced: z.enum(['error', 'borrador']).default('error'),
  dryRun: z.boolean().default(true),
})
export type EntryImportInput = z.input<typeof entryImportInput>

export type GlImportResult = ImportResult & {
  skipped?: number
  // Entries saved, or to be saved when it is only a review.
  entries?: { entryType: string; period: string; number: string; date: string; concept: string; lines: number; debit: string; draft: boolean }[]
}

const strip = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
// First cell of a heading row, in any of the names in use.
const HEADINGS = { chart: ['cuenta', 'codigo', 'code'], entries: ['tipo', 'tipopar', 'tipo de partida'] }

function toRows<K extends string>(text: string, columns: readonly K[], headings: string[]) {
  const rows = parseCsv(text)
  if (rows[0] && headings.includes(strip(rows[0].cells[0] ?? ''))) rows.shift()
  return rows.map(({ line, cells }) => ({
    row: line,
    ...(Object.fromEntries(columns.map((c, i) => [c, (cells[i] ?? '').slice(0, 500)])) as Record<K, string>),
  }))
}
export const chartRowsOf = (text: string) => toRows(text, CHART_COLUMNS, HEADINGS.chart)
export const entryRowsOf = (text: string) => toRows(text, ENTRY_COLUMNS, HEADINGS.entries)

// 'S', 'sí', '1', 'x', 'T' (dBase) → true; blank → null; anything unknown → undefined.
export function parseFlag(raw: string): boolean | null | undefined {
  const v = strip(raw).replace(/\./g, '')
  if (v === '') return null
  if (['s', 'si', 'x', '1', 'true', 't', 'verdadero', 'v'].includes(v)) return true
  if (['n', 'no', '0', 'false', 'f', 'falso'].includes(v)) return false
  return undefined
}

// '05/03/2026', '5-3-2026', '2026-03-05' or '20260305' → '2026-03-05'. Validity is checked by the caller.
export function parseImportDate(raw: string): string | null {
  const v = raw.trim()
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v)
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, '0')}-${dmy[1]!.padStart(2, '0')}`
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : null
}

// '1,234.50', '$1234.5', '12,5' → decimal string with two places; blank → '0.00'.
// More than two decimals is an error, never a silent rounding.
export function parseImportMoney(raw: string): string | null {
  let v = raw.replace(/[\s$]/g, '')
  if (v === '' || v === '-') return '0.00'
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, '')
  else if (/^-?\d+,\d{1,2}$/.test(v)) v = v.replace(',', '.')
  const m = /^(-?)(\d{1,13})(?:\.(\d{0,2})0*)?$/.exec(v)
  return m ? `${m[1]}${m[2]}.${(m[3] ?? '').padEnd(2, '0')}` : null
}
