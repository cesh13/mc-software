'use client'

import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'

export type Value = string | boolean | null
export type Values = Record<string, Value>
export type Option = { value: string; label: string }

type Base = { key: string; label: string; hint?: string; required?: boolean; disabled?: boolean; span?: 2 | 3; show?: (v: Values) => boolean }
export type PayField = Base & (
  | { kind: 'text'; maxLength?: number; upper?: boolean; numeric?: boolean }
  | { kind: 'date' | 'money' | 'check' }
  | { kind: 'select'; options: Option[] }
  | { kind: 'title' }
)

const SPAN = { 2: 'sm:col-span-2', 3: 'sm:col-span-3' }

function Control({ f, value, first, onChange }: { f: PayField; value: Value; first: boolean; onChange: (v: Value) => void }) {
  const text = typeof value === 'string' ? value : ''
  if (f.kind === 'date') return <DateInput autoFocus={first} value={text} disabled={f.disabled} onChange={onChange} />
  if (f.kind === 'money') return <MoneyInput autoFocus={first} value={text || '0.00'} disabled={f.disabled} onChange={onChange} />
  if (f.kind === 'select') {
    return (
      <Select autoFocus={first} value={text} disabled={f.disabled} onChange={(e) => onChange(e.target.value)}>
        {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    )
  }
  if (f.kind !== 'text') return null
  return (
    <Input
      autoFocus={first} value={text} maxLength={f.maxLength} disabled={f.disabled} inputMode={f.numeric ? 'numeric' : undefined}
      className={f.upper ? 'font-mono uppercase' : undefined}
      onChange={(e) => onChange(f.upper ? e.target.value.toUpperCase() : e.target.value)}
    />
  )
}

// Dialog described by its fields. Blank texts and dates go out as null, disabled fields
// do not go out; F10 saves.
export function FieldsDialog(p: {
  title: string
  fields: PayField[]
  initial: Values
  saving: boolean
  error: unknown
  saveLabel?: string
  children?: ReactNode
  onSave: (values: Values) => Promise<unknown>
  onClose: () => void
}) {
  const [values, setValues] = useState<Values>(p.initial)
  const [missing, setMissing] = useState<string | null>(null)
  const visible = p.fields.filter((f) => !f.show || f.show(values))
  const firstKey = visible.find((f) => f.kind !== 'title' && f.kind !== 'check' && !f.disabled)?.key

  async function save() {
    if (p.saving) return
    const empty = visible.find((f) => f.required && !String(values[f.key] ?? '').trim())
    setMissing(empty ? `Complete el campo ${empty.label}.` : null)
    if (empty) return
    const clean: Values = { ...values }
    for (const f of p.fields) {
      const v = values[f.key]
      if (f.kind === 'title' || f.disabled) delete clean[f.key]
      else if (typeof v === 'string') clean[f.key] = v.trim() || null
    }
    await p.onSave(clean).catch(() => undefined) // The error is shown below.
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'F10') return
    e.preventDefault()
    void save()
  }

  return (
    <Dialog
      open wide title={p.title} onClose={p.onClose}
      footer={
        <>
          <Button onClick={p.onClose}>Cancelar (Esc)</Button>
          <Button variant="primary" disabled={p.saving} onClick={() => void save()}>{p.saveLabel ?? 'Grabar'} (F10)</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" onKeyDown={onKeyDown}>
        {visible.map((f) => {
          if (f.kind === 'title') {
            return <h3 key={f.key} className="border-b border-gray-200 pb-1 pt-1 text-sm font-semibold text-gray-800 sm:col-span-3">{f.label}</h3>
          }
          const set = (v: Value) => setValues((cur) => ({ ...cur, [f.key]: v }))
          if (f.kind === 'check') {
            return (
              <div key={f.key} className={f.span ? SPAN[f.span] : undefined}>
                <Checkbox label={f.label} checked={!!values[f.key]} disabled={f.disabled} onChange={(e) => set(e.target.checked)} />
              </div>
            )
          }
          return (
            <Field key={f.key} label={f.label} hint={f.hint} className={f.span ? SPAN[f.span] : undefined}>
              <Control f={f} value={values[f.key] ?? null} first={f.key === firstKey} onChange={set} />
            </Field>
          )
        })}
        {p.children && <div className="sm:col-span-3">{p.children}</div>}
        {(missing || p.error != null) && <div className="sm:col-span-3"><Alert>{missing ?? errorMessage(p.error)}</Alert></div>}
      </div>
    </Dialog>
  )
}

export const optionsOf = (labels: Record<string, string>): Option[] => Object.entries(labels).map(([value, label]) => ({ value, label }))
export const withBlank = (label: string, options: Option[]): Option[] => [{ value: '', label }, ...options]
export const catalogOptions = (rows: { id: string; code: string; name: string }[] | undefined): Option[] =>
  (rows ?? []).map((r) => ({ value: r.id, label: `${r.code} - ${r.name}` }))
