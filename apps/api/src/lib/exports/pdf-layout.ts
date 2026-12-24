import { formatReportCell, isNumericKind, type ParsedReportDoc } from '@accounting/shared'
import type { Face } from './pdf-text.js'

export type Section = ParsedReportDoc['sections'][number]
export const PAD = 3

// Column widths that fill `total`: every column gets what its content needs;
// when that does not fit, only the free-text columns shrink (and wrap).
export function columnWidths(s: Section, face: Face, size: number, total: number): number[] {
  const need = s.columns.map((c) => {
    const words = face.clean(c.label).split(' ')
    return Math.max(...words.map((w) => face.width(w, size - 1)))
  })
  for (const r of s.rows) {
    s.columns.forEach((c, i) => {
      const v = r.cells[i]
      // Text that spreads over the empty cells at its right does not widen its column.
      if (!v || spanOf(r.cells, i, s) > 1) return
      need[i] = Math.max(need[i]!, face.width(face.clean(formatReportCell(v, c.kind, c.blankZero)), size) + r.indent * 8)
    })
  }
  const w = need.map((n) => n + 2 * PAD + 2)
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const isText = s.columns.map((c) => c.kind === 'text')
  const extra = total - sum(w)
  if (extra >= 0) {
    // Leftover space goes to the text columns; without any, to all alike.
    const targets = isText.some(Boolean) ? isText : isText.map(() => true)
    const n = targets.filter(Boolean).length
    return w.map((x, i) => (targets[i] ? x + extra / n : x))
  }
  const fixed = sum(w.filter((_, i) => !isText[i]))
  const text = sum(w.filter((_, i) => isText[i]))
  const room = total - fixed
  const min = 40 * isText.filter(Boolean).length
  if (text > 0 && room >= min) return shrink(w, isText, room)
  return w.map((x) => (x * total) / sum(w))
}

// Narrow text columns keep their width; the wide ones share what is left.
function shrink(w: number[], isText: boolean[], room: number): number[] {
  const out = [...w]
  let pending = w.map((_, i) => i).filter((i) => isText[i])
  let left = room
  for (;;) {
    const share = left / pending.length
    const small = pending.filter((i) => w[i]! <= share)
    if (!small.length || small.length === pending.length) {
      for (const i of pending) out[i] = share
      return out
    }
    for (const i of small) left -= w[i]!
    pending = pending.filter((i) => !small.includes(i))
  }
}

// How many columns the text at `i` may use: itself plus the empty ones that follow.
export function spanOf(cells: (string | null)[], i: number, s: Section): number {
  if (isNumericKind(s.columns[i]!.kind)) return 1
  let n = 1
  while (i + n < s.columns.length && !cells[i + n]) n++
  return n
}
