'use client'

import { useState } from 'react'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { useEntryTypes } from '@/components/contabilidad/entries/use-gl-setup'
import { todayIso } from '@/components/inventario/format'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { useModuleMutation, useModuleQuery } from './use-module'

type Row = { key: string; value: unknown }
type Option = { value: string; label: string }

export type SettingField = { namespace: string; key: string; label: string; hint?: string } & (
  | { kind: 'account' | 'entryType' | 'check' }
  | { kind: 'select'; options: Option[]; empty?: string }
  // Text saved with a button; `dated` values keep the ones before their date.
  | { kind: 'text'; dated?: boolean; parse?: (text: string) => unknown; show?: (value: unknown) => string }
)

const URL = '/api/empresa-settings'

// Settings of a module for the active empresa. Each change is saved at once.
export function SettingsForm({ title, sections }: { title: string; sections: { title: string; fields: SettingField[] }[] }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const editable = can('core.settings.manage')
  const settings = useModuleQuery<(Row & { namespace: string })[]>(URL)
  const types = useEntryTypes()
  const save = useModuleMutation((v: Row & { namespace: string; validFrom?: string }) => apiFetch(URL, { method: 'PUT', json: v }))
  const valueOf = (f: SettingField) => settings.data?.find((s) => s.namespace === f.namespace && s.key === f.key)?.value
  const put = (f: SettingField, value: unknown, validFrom?: string) => save.mutate({ namespace: f.namespace, key: f.key, value, validFrom })

  function control(f: SettingField) {
    const value = valueOf(f)
    if (f.kind === 'check') {
      return <Checkbox key={f.key} label={f.label} checked={value === true} disabled={!editable} onChange={(e) => put(f, e.target.checked)} />
    }
    if (f.kind === 'text') {
      const shown = f.show ? f.show(value) : String(value ?? '')
      return <TextSetting key={`${f.key}:${shown}`} field={f} shown={shown} disabled={!editable || save.isPending} onSave={(v, from) => put(f, v, from)} />
    }
    const options = f.kind === 'entryType' ? (types.data ?? []).map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` })) : f.kind === 'select' ? f.options : []
    const empty = f.kind === 'select' ? f.empty : '(sin elegir)'
    return (
      <Field key={f.key} label={f.label} hint={f.hint}>
        {f.kind === 'account'
          ? <AccountPicker detailOnly value={(value as string | null) ?? null} disabled={!editable} ariaLabel={f.label} onChange={(a) => put(f, a?.id ?? null)} />
          : (
            <Select value={(value as string | null) ?? ''} disabled={!editable} onChange={(e) => put(f, e.target.value || null)}>
              {empty && <option value="">{empty}</option>}
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          )}
      </Field>
    )
  }
  return (
    <div className="max-w-2xl">
      <PageHeader title={title} subtitle={empresa.name} />
      {settings.isLoading && <Loading />}
      {(settings.error ?? save.error) != null && <div className="mb-3"><Alert>{errorMessage(settings.error ?? save.error)}</Alert></div>}
      {settings.data && sections.map((s) => (
        <section key={s.title} className="mb-6">
          <h2 className="mb-2 border-b border-gray-200 pb-1 text-sm font-semibold text-gray-800">{s.title}</h2>
          <div className="flex flex-col gap-4">{s.fields.map(control)}</div>
        </section>
      ))}
      {!editable && <Alert kind="info">Solo quien administra la configuración de la empresa puede cambiar estos valores.</Alert>}
    </div>
  )
}

function TextSetting({ field, shown, disabled, onSave }: {
  field: SettingField & { kind: 'text' }; shown: string; disabled: boolean; onSave: (value: unknown, from?: string) => void
}) {
  const [text, setText] = useState(shown)
  const [from, setFrom] = useState(todayIso())
  return (
    <div className="flex items-end gap-2">
      <Field label={field.label} hint={field.hint} className="grow"><Input value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} /></Field>
      {field.dated && text !== shown && <Field label="Vigente desde" className="w-40"><DateInput value={from} onChange={setFrom} /></Field>}
      <Button disabled={disabled || text === shown || (field.dated && !from)} onClick={() => onSave(field.parse ? field.parse(text) : text.trim(), field.dated ? from : undefined)}>Guardar</Button>
    </div>
  )
}
