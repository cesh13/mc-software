// A report ready to export: what the screen shows, as plain data. The API turns
// it into PDF or Excel (docs/sistema/exportaciones.md). Browser-safe.
import { z } from 'zod'

export const EXPORT_FORMATS = ['pdf', 'xlsx'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const EXPORT_MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

// text   — as is                      code — account or product code: never a number in Excel
// money  — '1234.50' → 1,234.50       qty  — up to five decimals, no trailing zeros
// cost   — up to five decimals, at least two
// int    — '12'                       date — 'AAAA-MM-DD' → dd/mm/aaaa
export const REPORT_KINDS = ['text', 'code', 'money', 'qty', 'cost', 'int', 'date'] as const
export type ReportCellKind = (typeof REPORT_KINDS)[number]

export const REPORT_ROW_STYLES = ['normal', 'bold', 'total', 'muted'] as const
export type ReportRowStyle = (typeof REPORT_ROW_STYLES)[number]

export const EXPORT_MAX_ROWS = 100_000

const text = z.string().max(2000)
const columnSchema = z.object({
  label: z.string().max(120),
  kind: z.enum(REPORT_KINDS).default('text'),
  // Leave amounts equal to zero blank (as MoneyTd does on screen).
  blankZero: z.boolean().default(false),
})
const rowSchema = z.object({
  // One value per column, exact strings. A text followed by empty cells spreads over them.
  cells: z.array(text.nullable()).max(40),
  style: z.enum(REPORT_ROW_STYLES).default('normal'),
  // Tree level, from 0: indents the first text column.
  indent: z.number().int().min(0).max(20).default(0),
})
const sectionSchema = z.object({
  title: text.optional(),
  columns: z.array(columnSchema).min(1).max(40),
  rows: z.array(rowSchema),
  note: text.optional(),
})

export const reportDocSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    // Period or range.
    subtitle: text.optional(),
    // Default: landscape from eight columns on.
    orientation: z.enum(['portrait', 'landscape']).optional(),
    sections: z.array(sectionSchema).min(1).max(20_000),
    notes: z.array(text).max(50).default([]),
    // Signature lines at the end.
    signatures: z.array(z.object({ name: z.string().max(120), role: z.string().max(120) })).max(4).default([]),
  })
  .superRefine((d, ctx) => {
    if (d.sections.reduce((n, s) => n + s.rows.length, 0) > EXPORT_MAX_ROWS) {
      ctx.addIssue({ code: 'custom', message: 'El reporte es demasiado grande para exportarlo; reduzca el rango.' })
    }
    if (d.sections.some((s) => s.rows.some((r) => r.cells.length > s.columns.length))) {
      ctx.addIssue({ code: 'custom', message: 'Una fila tiene más celdas que columnas.' })
    }
  })

export type ReportDoc = z.input<typeof reportDocSchema>
export type ParsedReportDoc = z.output<typeof reportDocSchema>
export type ReportSection = ReportDoc['sections'][number]
export type ReportRow = ReportSection['rows'][number]

// Letterhead and stamp, filled in by the server.
export type ReportStamp = {
  empresa: string
  nit: string
  nrc: string
  userName: string
  // ISO timestamp.
  at: string
}

const stripZeros = (dec: string, min: number) => {
  const t = dec.replace(/0+$/, '')
  return t.length < min ? (t + '0'.repeat(min)).slice(0, min) : t
}

const NUMERIC = /^-?\d+(\.\d+)?$/
export const isNumericText = (v: string): boolean => NUMERIC.test(v)
const isZeroText = (v: string) => /^-?0*(\.0*)?$/.test(v)

// How a cell reads on paper. Values that do not match their kind are shown as they come.
export function formatReportCell(value: string | null | undefined, kind: ReportCellKind, blankZero = false): string {
  if (value === null || value === undefined || value === '') return ''
  if (kind === 'date') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    return m ? `${m[3]}/${m[2]}/${m[1]}` : value
  }
  if (kind === 'text' || kind === 'code' || !isNumericText(value)) return value
  if (blankZero && isZeroText(value)) return ''
  const negative = value.startsWith('-')
  const [int = '0', dec = ''] = (negative ? value.slice(1) : value).split('.')
  const grouped = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const decimals = kind === 'int' ? '' : kind === 'money' ? (dec + '00').slice(0, 2) : stripZeros(dec, kind === 'cost' ? 2 : 0)
  return `${negative ? '-' : ''}${grouped}${decimals ? `.${decimals}` : ''}`
}

export const isNumericKind = (k: ReportCellKind): boolean => k === 'money' || k === 'qty' || k === 'cost' || k === 'int'

export function reportFileName(doc: Pick<ReportDoc, 'title' | 'subtitle'>, format: ExportFormat): string {
  const base = [doc.title, doc.subtitle].filter(Boolean).join(' ')
    .replace(/(\d{2})\/(\d{2})\/(\d{4})/g, '$3-$2-$1')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 _-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120).trim()
  return `${base || 'reporte'}.${format}`
}
