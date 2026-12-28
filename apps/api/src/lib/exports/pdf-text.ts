import { StandardFonts, type PDFDocument, type PDFFont } from 'pdf-lib'

// Text measuring and wrapping with cached glyph widths (pdf-lib's own measuring
// is too slow for books of thousands of lines).

const SUBSTITUTES: Record<string, string> = { '\t': ' ', '\u00a0': ' ', '\u2212': '-', '\u2192': '->', '\u2264': '<=', '\u2265': '>=' }

export class Face {
  private widths = new Map<string, number>()
  private known: Set<number>

  constructor(readonly font: PDFFont) {
    this.known = new Set(font.getCharacterSet())
  }

  // The standard fonts only hold Western characters; anything else becomes '?'.
  clean(s: string): string {
    let out = ''
    for (const ch of s) out += this.known.has(ch.codePointAt(0)!) ? ch : SUBSTITUTES[ch] ?? (ch < ' ' ? ' ' : '?')
    return out
  }

  // Width at size 1.
  private unit(ch: string): number {
    let w = this.widths.get(ch)
    if (w === undefined) {
      w = this.font.widthOfTextAtSize(ch, 1000) / 1000
      this.widths.set(ch, w)
    }
    return w
  }

  width(s: string, size: number): number {
    let w = 0
    for (const ch of s) w += this.unit(ch)
    return w * size
  }

  // Breaks on spaces; a word wider than the column is cut.
  wrap(s: string, size: number, max: number): string[] {
    if (this.width(s, size) <= max) return [s]
    const lines: string[] = []
    let line = ''
    for (let word of s.split(' ')) {
      const joined = line ? `${line} ${word}` : word
      if (this.width(joined, size) <= max) {
        line = joined
        continue
      }
      if (line) lines.push(line)
      while (word.length > 1 && this.width(word, size) > max) {
        let n = word.length - 1
        while (n > 1 && this.width(word.slice(0, n), size) > max) n--
        lines.push(word.slice(0, n))
        word = word.slice(n)
      }
      line = word
    }
    lines.push(line)
    return lines
  }
}

export async function loadFaces(pdf: PDFDocument): Promise<{ regular: Face; bold: Face; italic: Face }> {
  const [regular, bold, italic] = await Promise.all(
    [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique].map((f) => pdf.embedFont(f)),
  )
  return { regular: new Face(regular!), bold: new Face(bold!), italic: new Face(italic!) }
}
