import { PDFDocument, rgb, type PDFPage } from 'pdf-lib'
import { formatReportCell, isNumericKind, type ParsedReportDoc, type ReportStamp } from '@accounting/shared'
import { PAD, columnWidths, spanOf, type Section } from './pdf-layout.js'
import { loadFaces, type Face } from './pdf-text.js'
import { generatedLine, taxLine } from './stamp.js'

const LETTER: [number, number] = [612, 792]
const MARGIN = 36
const SIZE = 8
const LEADING = 10
const BLACK = rgb(0, 0, 0)
const GRAY = rgb(0.4, 0.4, 0.4)
const RULE = rgb(0.75, 0.75, 0.75)
const HEAD = rgb(0.9, 0.91, 0.92)

// Letter-size PDF with the letterhead on every page and repeated column headings.
export async function renderPdf(doc: ParsedReportDoc, stamp: ReportStamp): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(doc.title)
  pdf.setProducer('MC Software')
  pdf.setCreator('MC Software')
  const { regular, bold, italic } = await loadFaces(pdf)
  const cols = Math.max(...doc.sections.map((s) => s.columns.length))
  const landscape = (doc.orientation ?? (cols > 7 ? 'landscape' : 'portrait')) === 'landscape'
  const [W, H] = landscape ? [LETTER[1], LETTER[0]] : LETTER
  const inner = W - 2 * MARGIN
  const bottom = MARGIN + 16
  let page!: PDFPage
  let y = 0

  const put = (s: string, x: number, at: number, face: Face, size: number, color = BLACK) => {
    if (s) page.drawText(s, { x, y: at, size, font: face.font, color })
  }
  const rule = (at: number, color = RULE, thickness = 0.5) =>
    page.drawLine({ start: { x: MARGIN, y: at }, end: { x: MARGIN + inner, y: at }, thickness, color })
  const newPage = () => {
    page = pdf.addPage([W, H])
    y = H - MARGIN
    const heading = (s: string, face: Face, size: number, color = BLACK) => {
      for (const l of face.wrap(face.clean(s), size, inner)) {
        y -= size + 2
        put(l, MARGIN, y, face, size, color)
      }
    }
    heading(stamp.empresa, bold, 12)
    heading(taxLine(stamp), regular, 8, GRAY)
    heading(doc.title, bold, 10)
    if (doc.subtitle) heading(doc.subtitle, regular, 9)
    y -= 6
    rule(y, BLACK, 0.8)
    y -= 6
  }
  const paragraph = (s: string, face: Face, size: number, color = BLACK) => {
    for (const l of face.wrap(face.clean(s), size, inner)) {
      if (y - LEADING < bottom) newPage()
      y -= size + 2
      put(l, MARGIN, y, face, size, color)
    }
  }

  const drawHead = (s: Section, w: number[]) => {
    const size = SIZE - 1
    const labels = s.columns.map((c, i) => bold.wrap(bold.clean(c.label), size, w[i]! - 2 * PAD))
    const h = Math.max(...labels.map((l) => l.length)) * (size + 1.5) + 5
    page.drawRectangle({ x: MARGIN, y: y - h, width: inner, height: h, color: HEAD })
    let x = MARGIN
    labels.forEach((lines, i) => {
      lines.forEach((l, k) => {
        const right = isNumericKind(s.columns[i]!.kind)
        const at = right ? x + w[i]! - PAD - bold.width(l, size) : x + PAD
        put(l, at, y - (k + 1) * (size + 1.5) - 1, bold, size)
      })
      x += w[i]!
    })
    y -= h + 1
  }

  // Hands the server back to other users every few hundred rows.
  let drawn = 0
  const breathe = async () => {
    if (++drawn % 200 === 0) await new Promise((r) => setImmediate(r))
  }

  const drawSection = async (s: Section) => {
    // Widths are measured in bold: no value of a total row can overflow.
    const w = columnWidths(s, bold, SIZE, inner)
    const indentCol = Math.max(0, s.columns.findIndex((c) => c.kind === 'text'))
    if (y - 60 < bottom) newPage()
    if (s.title) {
      paragraph(s.title, bold, 9)
      y -= 4
    }
    drawHead(s, w)
    for (const r of s.rows) {
      const face = r.style === 'muted' ? italic : r.style === 'normal' ? regular : bold
      const cells: { lines: string[]; x: number; w: number; right: boolean }[] = []
      let x = MARGIN
      s.columns.forEach((c, i) => {
        const v = formatReportCell(r.cells[i], c.kind, c.blankZero)
        if (v) {
          const pad = i === indentCol ? r.indent * 8 : 0
          const width = w.slice(i, i + spanOf(r.cells, i, s)).reduce((a, b) => a + b, 0) - pad
          const right = isNumericKind(c.kind)
          const clean = face.clean(v)
          cells.push({ lines: right ? [clean] : face.wrap(clean, SIZE, width - 2 * PAD), x: x + pad, w: width, right })
        }
        x += w[i]!
      })
      const h = Math.max(1, ...cells.map((c) => c.lines.length)) * LEADING + 2
      if (y - h < bottom) {
        newPage()
        drawHead(s, w)
      }
      if (r.style === 'total') rule(y, BLACK, 0.8)
      for (const c of cells) {
        c.lines.forEach((l, k) => {
          const at = c.right ? c.x + c.w - PAD - face.width(l, SIZE) : c.x + PAD
          put(l, at, y - (k + 1) * LEADING + 1, face, SIZE, r.style === 'muted' ? GRAY : BLACK)
        })
      }
      y -= h
      rule(y)
      await breathe()
    }
    if (s.note) paragraph(s.note, italic, SIZE, GRAY)
    y -= 12
  }

  newPage()
  for (const s of doc.sections) await drawSection(s)
  for (const n of doc.notes) paragraph(n, regular, SIZE, GRAY)

  if (doc.signatures.length) {
    if (y - 70 < bottom) newPage()
    y -= 45
    const slot = inner / doc.signatures.length
    doc.signatures.forEach((g, i) => {
      const x = MARGIN + i * slot
      page.drawLine({ start: { x: x + 15, y }, end: { x: x + slot - 15, y }, thickness: 0.6, color: BLACK })
      ;[g.name, g.role].forEach((t, k) => {
        const s = regular.wrap(regular.clean(t), SIZE, slot - 30)[0]!
        put(s, x + (slot - regular.width(s, SIZE)) / 2, y - 10 - k * 10, k ? regular : bold, SIZE)
      })
    })
  }

  const pages = pdf.getPages()
  const left = regular.clean(generatedLine(stamp))
  pages.forEach((p, i) => {
    page = p
    const right = `Página ${i + 1} de ${pages.length}`
    put(left, MARGIN, MARGIN, regular, 7, GRAY)
    put(right, MARGIN + inner - regular.width(right, 7), MARGIN, regular, 7, GRAY)
  })
  return pdf.save()
}
