import {
  formatReportCell, isNumericKind, isNumericText,
  type ParsedReportDoc, type ReportCellKind, type ReportRowStyle, type ReportStamp,
} from '@accounting/shared'
import { spanOf } from './pdf-layout.js'
import { stampLines } from './stamp.js'
import { Styles } from './xlsx-styles.js'
import { zip } from './zip.js'

// eslint-disable-next-line no-control-regex
const xml = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function columnName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

// Excel day number of an ISO date (1900 system), or null.
export function excelDate(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null
  const ms = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
  const n = Math.round((ms - Date.UTC(1899, 11, 30)) / 86_400_000)
  return Number.isNaN(n) || n < 61 ? null : n
}

// One sheet: letterhead, then every section one under the other. Amounts are
// real numbers and dates real dates, so the reader can keep calculating; any
// other text is a string and can never run as a formula.
export function renderXlsx(doc: ParsedReportDoc, stamp: ReportStamp): Buffer {
  const st = new Styles()
  const rows: string[] = []
  const widths: number[] = []

  const add = (cells: string[]) => rows.push(`<row r="${rows.length + 1}">${cells.join('')}</row>`)
  const str = (col: number, v: string, style: number) =>
    `<c r="${columnName(col)}${rows.length + 1}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
  const line = (v: string, style: number) => add([str(0, v, style)])

  const cell = (col: number, v: string | null, kind: ReportCellKind, look: ReportRowStyle, indent: number, blankZero: boolean, spreads: boolean) => {
    const style = st.id(look, kind, { indent })
    const shown = formatReportCell(v, kind, blankZero)
    if (!v || !shown) return `<c r="${columnName(col)}${rows.length + 1}" s="${style}"/>`
    if (!spreads) widths[col] = Math.max(widths[col] ?? 0, shown.length + indent * 2)
    const n = kind === 'date' ? excelDate(v) : isNumericKind(kind) && isNumericText(v) ? v : null
    return n === null ? str(col, v, style) : `<c r="${columnName(col)}${rows.length + 1}" s="${style}"><v>${n}</v></c>`
  }

  line(stamp.empresa, st.id('title', 'text'))
  line(doc.title, st.id('bold', 'text'))
  if (doc.subtitle) line(doc.subtitle, st.id('normal', 'text'))
  for (const l of stampLines(stamp)) line(l, st.id('muted', 'text'))

  let headerRow = 0
  for (const s of doc.sections) {
    add([])
    if (s.title) line(s.title, st.id('bold', 'text'))
    add(s.columns.map((c, i) => {
      widths[i] = Math.max(widths[i] ?? 0, c.label.length + 1)
      return str(i, c.label, st.id('head', 'text', { right: isNumericKind(c.kind) }))
    }))
    headerRow = rows.length
    const indentCol = Math.max(0, s.columns.findIndex((c) => c.kind === 'text'))
    for (const r of s.rows) {
      add(s.columns.map((c, i) => cell(i, r.cells[i] ?? null, c.kind, r.style, i === indentCol ? r.indent : 0, c.blankZero, spanOf(r.cells, i, s) > 1)))
    }
    if (s.note) line(s.note, st.id('muted', 'text'))
  }
  if (doc.notes.length) add([])
  for (const n of doc.notes) line(n, st.id('muted', 'text'))
  for (const g of doc.signatures) {
    add([])
    line(g.name, st.id('bold', 'text'))
    line(g.role, st.id('normal', 'text'))
  }

  const pane = doc.sections.length === 1
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(9, (w ?? 0) + 2))}" customWidth="1"/>`).join('')
  const landscape = doc.orientation === 'landscape' || (!doc.orientation && widths.length > 7)
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg = 'http://schemas.openxmlformats.org/package/2006'
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  return zip([
    { name: '[Content_Types].xml', data: `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Reporte" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: st.xml() },
    { name: 'xl/worksheets/sheet1.xml', data: `${head}<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${pane}<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData><pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="${landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>` },
  ])
}
