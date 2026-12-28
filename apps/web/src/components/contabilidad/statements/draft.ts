import {
  STATEMENT_MODELS, type StatementKind, type StatementLine, type StatementTemplate, type StatementTemplateInput,
} from '@accounting/shared'

export type TemplateDraft = { id: string | null; name: string; kind: StatementKind; lines: StatementLine[]; baseKey: string | null }

export const newDraft = (name: string, kind: StatementKind): TemplateDraft => ({ id: null, name, kind, ...STATEMENT_MODELS[kind] })
export const draftOf = (t: StatementTemplate): TemplateDraft => ({ id: t.id, name: t.name, kind: t.kind, lines: t.lines, baseKey: t.baseKey })
export const inputOf = ({ name, kind, lines, baseKey }: TemplateDraft): StatementTemplateInput => ({ name, kind, lines, baseKey })

function freeKey(lines: StatementLine[]): string {
  let n = lines.length + 1
  while (lines.some((l) => l.key === `r${n}`)) n++
  return `r${n}`
}

export function blankLine(kind: StatementLine['kind'], lines: StatementLine[]): StatementLine {
  const key = freeKey(lines)
  if (kind === 'titulo') return { key, kind, label: '' }
  if (kind === 'total') return { key, kind, label: '', terms: [] }
  return { key, kind, label: '', basis: 'movimiento', accounts: [] }
}

// Totals only look at lines above them: drops the references that a removal or
// a move left without a line.
export function cleanTerms(lines: StatementLine[]): StatementLine[] {
  const above = new Set<string>()
  return lines.map((l) => {
    const line = l.kind === 'total' ? { ...l, terms: l.terms.filter((t) => above.has(t.key)) } : l
    if (l.kind !== 'titulo') above.add(l.key)
    return line
  })
}

export function moveLine(lines: StatementLine[], from: number, step: 1 | -1): StatementLine[] {
  const to = from + step
  if (to < 0 || to >= lines.length) return lines
  const next = [...lines]
  ;[next[from], next[to]] = [next[to], next[from]]
  return cleanTerms(next)
}
