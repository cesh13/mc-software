'use client'

import { useState } from 'react'
import { TAX_RATE_SETTINGS } from '@accounting/shared'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Dialog } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { startDate } from './files'

const ROWS = [...TAX_RATE_SETTINGS.map(({ key, label }) => ({ key, label })), { key: 'advanceRate', label: 'Anticipo a cuenta de IVA (%)' }]
const show = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(v ?? ''))
const today = () => { const d = new Date(); return startDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) }

type Props = { value: <T>(key: string) => T | undefined; disabled: boolean; onSave: (key: string, value: unknown, validFrom: string) => void }

// Each rate changes from a date on: documents before it keep the old one.
export function RatesForm({ value, disabled, onSave }: Props) {
  const [edit, setEdit] = useState<{ key: string; label: string; text: string; from: string } | null>(null)
  const isFlag = edit !== null && typeof value(edit.key) === 'boolean'
  const save = () => {
    if (!edit?.from || !edit.text) return
    onSave(edit.key, isFlag ? edit.text === 'Sí' : edit.text, edit.from)
    setEdit(null)
  }
  return (
    <>
      <Table aria-label="Tasas">
        <thead><tr><Th>Concepto</Th><Th className="w-32 text-right">Hoy vale</Th><Th className="w-28" /></tr></thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.key}>
              <Td>{r.label}</Td><Td className="text-right tabular-nums">{show(value(r.key))}</Td>
              <Td className="text-right"><Button size="sm" disabled={disabled} onClick={() => setEdit({ ...r, text: show(value(r.key)), from: today() })}>Cambiar</Button></Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Dialog open={edit !== null} title={edit?.label ?? ''} onClose={() => setEdit(null)}
        footer={<><Button onClick={() => setEdit(null)}>Cancelar</Button><Button variant="primary" disabled={!edit?.text || !edit.from} onClick={save}>Guardar</Button></>}>
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor nuevo">
              {isFlag
                ? <Select value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })}><option>Sí</option><option>No</option></Select>
                : <Input autoFocus inputMode="decimal" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value.trim() })} />}
            </Field>
            <Field label="Vigente desde"><DateInput value={edit.from} onChange={(from) => setEdit({ ...edit, from })} /></Field>
            <p className="text-sm text-gray-600 sm:col-span-2">Los documentos con fecha anterior siguen con el valor de antes.</p>
          </div>
        )}
      </Dialog>
    </>
  )
}
