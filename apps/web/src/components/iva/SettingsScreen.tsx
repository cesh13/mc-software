'use client'

import { useState } from 'react'
import { INCOME_TYPES } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import type { Signer } from './BookScreen'
import { startDate } from './files'
import { IncomeCodes } from './IncomeCodes'
import { RatesForm } from './RatesForm'
import { useTaxMutation, useTaxSettings } from './use-tax'

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

export function SettingsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const editable = can('core.settings.manage')
  const s = useTaxSettings()
  const save = useTaxMutation((v: { key: string; value: unknown; validFrom?: string }) =>
    apiFetch('/api/empresa-settings', { method: 'PUT', json: { namespace: 'tax', ...v } }))
  const set = (key: string, value: unknown) => save.mutate({ key, value })
  const confirmed = s.value<{ by: string; date: string } | null>('ratesConfirmed')
  return (
    <div className="max-w-3xl">
      <PageHeader title="Configuración de IVA" subtitle={empresa.name} />
      {s.isLoading && <Loading />}
      {(s.error ?? save.error) != null && <div className="mb-3"><Alert>{errorMessage(s.error ?? save.error)}</Alert></div>}
      {s.data && (
        <div className="flex flex-col gap-6">
          {!editable && <Alert kind="info">Solo quien administra la configuración de la empresa puede cambiar estos valores.</Alert>}
          <section>
            <h2 className="mb-2 font-semibold">Tasas y montos mínimos</h2>
            <RatesForm value={s.value} disabled={!editable || save.isPending} onSave={(key, value, validFrom) => save.mutate({ key, value, validFrom })} />
            <div className="mt-3">
              {confirmed
                ? <Alert kind="success">Confirmados por {confirmed.by} el {formatDate(confirmed.date)}. {editable && <Button size="sm" onClick={() => set('ratesConfirmed', null)}>Quitar confirmación</Button>}</Alert>
                : <Confirm disabled={!editable} onConfirm={(by) => set('ratesConfirmed', { by, date: startDate(thisMonth()) })} />}
            </div>
          </section>
          <section className="grid gap-3 sm:grid-cols-2">
            <h2 className="font-semibold sm:col-span-2">Archivos y libros</h2>
            <Field label="Tipo de ingreso habitual en ventas">
              <Select value={s.value<string>('defaultIncomeType')} disabled={!editable} onChange={(e) => set('defaultIncomeType', e.target.value)}>
                {Object.entries(INCOME_TYPES).map(([k, v]) => <option key={k} value={k}>{k} - {v}</option>)}
              </Select>
            </Field>
            <Field label="Codificación de los archivos">
              <Select value={s.value<string>('annexEncoding')} disabled={!editable} onChange={(e) => set('annexEncoding', e.target.value)}>
                <option value="windows-1252">Windows (la habitual)</option><option value="utf-8">UTF-8</option>
              </Select>
            </Field>
            <Signers value={s.value<Signer[]>('signers') ?? []} disabled={!editable} onSave={(v) => set('signers', v)} />
          </section>
          {can('coa.account.view') && (
            <section className="grid gap-3 sm:grid-cols-2">
              <h2 className="font-semibold sm:col-span-2">Cuentas para comparar con contabilidad</h2>
              <Field label="Cuenta de IVA crédito fiscal">
                <AccountPicker detailOnly disabled={!editable} value={s.value<string | null>('vatCreditAccountId') ?? null} onChange={(a) => set('vatCreditAccountId', a?.id ?? null)} />
              </Field>
              <Field label="Cuenta de IVA débito fiscal">
                <AccountPicker detailOnly disabled={!editable} value={s.value<string | null>('vatDebitAccountId') ?? null} onChange={(a) => set('vatDebitAccountId', a?.id ?? null)} />
              </Field>
            </section>
          )}
          <IncomeCodes />
        </div>
      )}
    </div>
  )
}

function Confirm({ disabled, onConfirm }: { disabled: boolean; onConfirm: (by: string) => void }) {
  const [by, setBy] = useState('')
  const [checked, setChecked] = useState(false)
  return (
    <div className="flex flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
      <p>Son los valores propuestos. Falta que el contador los confirme, junto con los formatos de los archivos.</p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Nombre del contador" className="w-64"><Input value={by} maxLength={80} disabled={disabled} onChange={(e) => setBy(e.target.value)} /></Field>
        <Checkbox label="Ya los revisó y son correctos" checked={checked} disabled={disabled} onChange={(e) => setChecked(e.target.checked)} />
        <Button disabled={disabled || !checked || !by.trim()} onClick={() => onConfirm(by.trim())}>Confirmar</Button>
      </div>
    </div>
  )
}

function Signers({ value, disabled, onSave }: { value: Signer[]; disabled: boolean; onSave: (v: Signer[]) => void }) {
  const [rows, setRows] = useState<Signer[]>([0, 1].map((n) => value[n] ?? { name: '', title: '' }))
  const change = (n: number, patch: Partial<Signer>) => setRows(rows.map((r, i) => (i === n ? { ...r, ...patch } : r)))
  return (
    <div className="sm:col-span-2">
      {rows.map((r, n) => (
        <div key={n} className="mb-2 grid gap-3 sm:grid-cols-2">
          <Field label={`Firma ${n + 1}: nombre`}><Input value={r.name} maxLength={80} disabled={disabled} onChange={(e) => change(n, { name: e.target.value })} /></Field>
          <Field label={`Firma ${n + 1}: cargo`}><Input value={r.title} maxLength={80} disabled={disabled} onChange={(e) => change(n, { title: e.target.value })} /></Field>
        </div>
      ))}
      <Button size="sm" disabled={disabled} onClick={() => onSave(rows.filter((r) => r.name.trim()))}>Guardar firmas</Button>
    </div>
  )
}
