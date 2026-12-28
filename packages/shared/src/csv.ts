// Delimited text (CSV, or cells pasted from a spreadsheet) to rows of cells. Browser-safe.

const DELIMITERS = ['\t', ';', ','] as const

// The delimiter that appears most in the first line, outside quotes.
export function detectDelimiter(text: string): string {
  const first = (text.replace(/^\uFEFF/, '').split(/\r?\n/).find((l) => l.trim()) ?? '').replace(/"[^"]*"/g, '')
  let best: string = ';'
  let most = 0
  for (const d of DELIMITERS) {
    const n = first.split(d).length - 1
    if (n > most) [best, most] = [d, n]
  }
  return best
}

export type CsvRow = { line: number; cells: string[] }

// Quoted cells may hold the delimiter, doubled quotes and line breaks. Blank
// rows are dropped; `line` is where the row starts in the file, from 1.
export function parseCsv(text: string, delimiter = detectDelimiter(text)): CsvRow[] {
  const src = text.replace(/^\uFEFF/, '')
  const rows: CsvRow[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  const endRow = () => {
    cells.push(cell.trim())
    if (cells.some((c) => c !== '')) rows.push({ line: start, cells })
    cells = []
    cell = ''
  }
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (ch === '\n') line++
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (src[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (ch === '"' && cell.trim() === '') {
      cell = ''
      quoted = true
    } else if (ch === delimiter) {
      cells.push(cell.trim())
      cell = ''
    } else if (ch === '\n') {
      endRow()
      start = line
    } else if (ch !== '\r') cell += ch
  }
  endRow()
  return rows
}
