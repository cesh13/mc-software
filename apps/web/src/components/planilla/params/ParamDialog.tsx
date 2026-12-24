'use client'

import { useState } from 'react'
import { PARAM_LABELS, type ParamKind, type ParamSet } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { Td, Th } from '@/components/ui/table'
import { PAY_API, usePayMutation } from '../use-payroll'
import { PARAM_SPECS, fromDraft, toDraft, type Draft, type ParamCell, type Row } from './spec'

// Changes a legal value, or adds the one that starts on another date (`renew`).
export function ParamDialog({ param, renew, onClose }: { param: ParamSet; renew: boolean; onClose: () => void }) {
  const kind: ParamKind = param.kind
  const spec = PARAM_SPECS[kind]
  const [from, setFrom] = useState(renew ? '' : param.effectiveFrom)
  const [source, setSource] = useState(renew ? '' : param.source)
  const [draft, setDraft] = useState<Draft>(() => toDraft(kind, param.value))
  const save = usePayMutation((v: object) => apiFetch(`${PAY_API}/params`, { method: 'PUT', json: v }))
  const submit = () => save.mutate({ kind, effectiveFrom: from, source, value: fromDraft(kind, draft) }, { onSuccess: onClose })
  const setRows = (key: string, rows: Row[]) => setDraft((d) => ({ ...d, tables: { ...d.tables, [key]: rows } }))
  return (
    <Dialog
      open wide title={`${renew ? 'Nueva vigencia' : 'Modificar'}: ${PARAM_LABELS[kind]}`} onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar (Esc)</Button>
          <Button variant="primary" disabled={save.isPending || !from} onClick={submit}>Grabar (F10)</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4" onKeyDown={(e) => { if (e.key === 'F10' && from && !save.isPending) { e.preventDefault(); submit() } }}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Vigente desde"><DateInput autoFocus={renew} value={from} disabled={!renew} onChange={setFrom} /></Field>
          <Field label="Decreto o fuente" className="sm:col-span-2"><Input value={source} maxLength={300} onChange={(e) => setSource(e.target.value)} /></Field>
          {spec.cells.map((c) => (
            <Cell key={c.key} cell={c} value={draft.cells[c.key]!} onChange={(v) => setDraft((d) => ({ ...d, cells: { ...d.cells, [c.key]: v } }))} />
          ))}
        </div>
        {(spec.tables ?? []).map((t) => (
          <RowsEditor key={t.key} label={t.label} columns={t.columns} rows={draft.tables[t.key]!} onChange={(rows) => setRows(t.key, rows)} />
        ))}
        <Alert kind="info">Al grabar queda sin confirmar. Las planillas ya cerradas no cambian.</Alert>
        {save.error != null && <Alert>{errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  )
}

function Cell({ cell: c, value, onChange }: { cell: ParamCell; value: string | boolean; onChange: (v: string | boolean) => void }) {
  if (c.type === 'bool') return <div className="self-end pb-2"><Checkbox label={c.label} checked={value === true} onChange={(e) => onChange(e.target.checked)} /></div>
  return (
    <Field label={c.label} hint={c.type === 'limit' ? 'Vacío: sin límite.' : undefined}>
      <Input value={String(value)} inputMode={c.type === 'text' ? undefined : 'decimal'} className={c.type === 'text' ? undefined : 'text-right tabular-nums'} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

function RowsEditor({ label, columns, rows, onChange }: { label: string; columns: ParamCell[]; rows: Row[]; onChange: (rows: Row[]) => void }) {
  const set = (i: number, key: string, v: string) => onChange(rows.map((r, n) => (n === i ? { ...r, [key]: v } : r)))
  return (
    <section>
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-800">{label}</h3>
        <Button size="sm" onClick={() => onChange([...rows, Object.fromEntries(columns.map((c) => [c.key, '']))])}>Agregar fila</Button>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead><tr>{columns.map((c) => <Th key={c.key}>{c.label}</Th>)}<Th className="w-16" /></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <Td key={c.key}>
                  <Input
                    aria-label={`${label}, fila ${i + 1}, ${c.label}`} value={String(r[c.key] ?? '')} placeholder={c.type === 'limit' ? 'Sin límite' : undefined}
                    className={c.type === 'text' ? undefined : 'text-right tabular-nums'} onChange={(e) => set(i, c.key, e.target.value)}
                  />
                </Td>
              ))}
              <Td><Button size="sm" variant="ghost" disabled={rows.length === 1} onClick={() => onChange(rows.filter((_, n) => n !== i))}>Quitar</Button></Td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
