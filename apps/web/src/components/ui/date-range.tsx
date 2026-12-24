'use client'

import { DateInput } from './date-input'
import { Field } from './form'

export type Range = { from: string; to: string }

export function monthRange(today = new Date()): Range {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) }
}
export const validRange = (r: Range) => !!r.from && !!r.to && r.from <= r.to

export function DateRange({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <>
      <Field label="Desde" className="w-36"><DateInput value={value.from} onChange={(from) => onChange({ ...value, from })} /></Field>
      <Field label="Hasta" className="w-36"><DateInput value={value.to} onChange={(to) => onChange({ ...value, to })} /></Field>
    </>
  )
}
