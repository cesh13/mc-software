'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { statementTemplateInput, type StatementLine } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { Button, cx } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { ActionToolbar } from '@/components/ui/toolbar'
import { blankLine, cleanTerms, inputOf, moveLine, type TemplateDraft } from './draft'
import { LineEditor } from './LineEditor'
import { useStatementMutations } from './use-statements'

const describe = (l: StatementLine) =>
  l.kind === 'titulo' ? 'Título' : l.kind === 'total' ? 'Total' : l.accounts.length ? `${l.accounts.length} cuenta${l.accounts.length === 1 ? '' : 's'}` : 'Sin cuentas'

// Edits a format: its lines on the left, the selected line on the right.
export function TemplateEditor({ initial, onDone }: { initial: TemplateDraft; onDone: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [index, setIndex] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const { save } = useStatementMutations()
  const line = draft.lines[index]
  const setLines = (lines: StatementLine[]) =>
    setDraft((d) => ({ ...d, lines, baseKey: lines.some((l) => l.key === d.baseKey) ? d.baseKey : null }))

  function add(kind: StatementLine['kind']) {
    const at = Math.min(index + 1, draft.lines.length)
    setLines([...draft.lines.slice(0, at), blankLine(kind, draft.lines), ...draft.lines.slice(at)])
    setIndex(at)
  }
  function move(step: 1 | -1) {
    const next = moveLine(draft.lines, index, step)
    if (next === draft.lines) return
    setLines(next)
    setIndex(index + step)
  }
  function remove() {
    setLines(cleanTerms(draft.lines.filter((_, i) => i !== index)))
    setIndex(Math.max(0, Math.min(index, draft.lines.length - 2)))
  }
  async function submit() {
    const parsed = statementTemplateInput.safeParse(inputOf(draft))
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      if (issue.path[0] === 'lines' && typeof issue.path[1] === 'number') setIndex(issue.path[1])
      return setProblem(issue.message)
    }
    setProblem(null)
    try {
      await save.mutateAsync({ id: draft.id, input: parsed.data })
      onDone()
    } catch {
      // Shown below.
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{ grabar: save.isPending ? undefined : () => void submit(), cancelar: onDone }} />
        <Field label="Nombre del formato" className="w-72">
          <Input value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field label="Porcentajes sobre" className="w-64">
          <Select value={draft.baseKey ?? ''} onChange={(e) => setDraft({ ...draft, baseKey: e.target.value || null })}>
            <option value="">(sin columna de porcentaje)</option>
            {draft.lines.filter((l) => l.kind !== 'titulo').map((l) => <option key={l.key} value={l.key}>{l.label || '(sin texto)'}</option>)}
          </Select>
        </Field>
      </div>
      {problem && <Alert>{problem}</Alert>}
      {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <Button size="sm" onClick={() => add('cuentas')}>+ Renglón con cuentas</Button>
            <Button size="sm" onClick={() => add('total')}>+ Total</Button>
            <Button size="sm" onClick={() => add('titulo')}>+ Título</Button>
            <span className="ml-auto flex gap-1">
              <Button size="sm" aria-label="Subir renglón" title="Subir renglón" disabled={index === 0} onClick={() => move(-1)}><ArrowUp size={14} /></Button>
              <Button size="sm" aria-label="Bajar renglón" title="Bajar renglón" disabled={index >= draft.lines.length - 1} onClick={() => move(1)}><ArrowDown size={14} /></Button>
              <Button size="sm" aria-label="Quitar renglón" title="Quitar renglón" disabled={!line} onClick={remove}><Trash2 size={14} /></Button>
            </span>
          </div>
          <ul className="overflow-hidden rounded-md border border-gray-200 bg-white">
            {draft.lines.map((l, i) => (
              <li key={l.key}>
                <button
                  type="button"
                  aria-current={i === index}
                  onClick={() => setIndex(i)}
                  className={cx(
                    'flex w-full items-center gap-2 border-b border-gray-100 px-3 py-1.5 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500',
                    i === index ? 'bg-blue-100/70' : 'hover:bg-blue-50/50',
                    l.kind !== 'cuentas' && 'font-semibold',
                  )}
                >
                  <span className={cx('flex-1', l.kind === 'cuentas' && 'pl-4')}>{l.label || '(sin texto)'}</span>
                  <span className={cx('text-xs font-normal', l.kind === 'cuentas' && !l.accounts.length ? 'text-amber-700' : 'text-gray-500')}>{describe(l)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {line && (
          <LineEditor
            key={line.key}
            line={line}
            above={draft.lines.slice(0, index)}
            onChange={(next) => setLines(draft.lines.map((l, i) => (i === index ? next : l)))}
          />
        )}
      </div>
    </div>
  )
}
