'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { useEntryTypes } from '@/components/contabilidad/entries/use-gl-setup'
import { Alert, ConfirmDialog, Loading, PageHeader } from './feedback'
import { Checkbox, Field, Input, Select } from './form'

export type SettingField = { key: string; label: string; hint?: string } & (
  | { kind: 'account' | 'check' | 'entryType' }
  | { kind: 'select'; options: { value: string; label: string }[]; none?: string; confirm?: { value: string; message: string } }
  | { kind: 'number'; min: number; max: number }
  | { kind: 'money' })
export type SettingSection = { title: string; fields: SettingField[] }

export function useSettings(namespace: string) {
  const list = useApi<{ key: string; value: unknown }[]>('/api/empresa-settings', { namespace })
  const save = useApiMutation((v: { key: string; value: unknown }) =>
    apiFetch('/api/empresa-settings', { method: 'PUT', json: { namespace, ...v } }))
  const value = <T,>(key: string) => list.data?.find((s) => s.key === key)?.value as T | undefined
  return { list, save, value }
}

// Typing clears the picker before choosing another account: only a choice, or
// leaving the field empty, is saved.
function AccountSetting(p: { value: string | null; disabled: boolean; label: string; onSave: (id: string | null) => void }) {
  const [id, setId] = useState(p.value)
  useEffect(() => setId(p.value), [p.value])
  return (
    <div onBlur={() => id === null && p.value !== null && p.onSave(null)}>
      <AccountPicker detailOnly disabled={p.disabled} value={id} ariaLabel={p.label} onChange={(a) => {
        setId(a?.id ?? null)
        if (a && a.id !== p.value) p.onSave(a.id)
      }} />
    </div>
  )
}

// Settings of a module for the active empresa. Each change is saved at once.
export function SettingsForm(p: { namespace: string; title: string; intro?: string; sections: SettingSection[]; children?: ReactNode }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const editable = can('core.settings.manage')
  const { list, save, value } = useSettings(p.namespace)
  const types = useEntryTypes()
  const [ask, setAsk] = useState<{ key: string; value: string; message: string } | null>(null)
  const put = (key: string, v: unknown) => save.mutate({ key, value: v })

  function control(f: SettingField) {
    const v = value(f.key)
    if (f.kind === 'account') {
      return <AccountSetting value={(v as string | null) ?? null} disabled={!editable} label={f.label} onSave={(id) => put(f.key, id)} />
    }
    if (f.kind === 'number' || f.kind === 'money') {
      return <Input key={String(v)} defaultValue={String(v ?? '')} disabled={!editable} inputMode="decimal" className="!w-40 text-right tabular-nums" onBlur={(e) => {
        const text = e.target.value.trim()
        if (text === String(v ?? '')) return
        if (f.kind === 'money') put(f.key, text.replace(/,/g, ''))
        else if (/^\d+$/.test(text)) put(f.key, Math.min(Math.max(Number(text), f.min), f.max))
      }} />
    }
    const options = f.kind === 'entryType' ? (types.data ?? []).map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` })) : f.kind === 'select' ? f.options : []
    const none = f.kind === 'entryType' ? '(sin elegir)' : f.kind === 'select' ? f.none : undefined
    return (
      <Select value={String(v ?? '')} disabled={!editable} onChange={(e) => {
        const next = e.target.value || null
        if (f.kind === 'select' && f.confirm && f.confirm.value === next) setAsk({ key: f.key, value: next, message: f.confirm.message })
        else put(f.key, next)
      }}>
        {none !== undefined && <option value="">{none}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    )
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title={p.title} subtitle={empresa.name} />
      {p.intro && <p className="mb-4 text-sm text-gray-600">{p.intro}</p>}
      {(list.error ?? save.error) != null && <div className="mb-3"><Alert>{errorMessage(list.error ?? save.error)}</Alert></div>}
      {list.isLoading && <Loading />}
      {list.data && p.sections.map((s) => (
        <section key={s.title} className="mb-6">
          <h2 className="mb-2 border-b border-gray-200 pb-1 text-sm font-semibold text-gray-800">{s.title}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {s.fields.map((f) => f.kind === 'check'
              ? <div key={f.key} className="sm:col-span-2"><Checkbox label={f.label} checked={value(f.key) === true} disabled={!editable} onChange={(e) => put(f.key, e.target.checked)} /></div>
              : <Field key={f.key} label={f.label} hint={f.hint}>{control(f)}</Field>)}
          </div>
        </section>
      ))}
      {p.children}
      <ConfirmDialog open={!!ask} title="Confirme el cambio" message={ask?.message ?? ''} confirmLabel="Cambiar" onClose={() => setAsk(null)}
        onConfirm={() => { if (ask) put(ask.key, ask.value); setAsk(null) }} />
      {!editable && list.data && <Alert kind="info">Solo quien administra la configuración de la empresa puede cambiar estos valores.</Alert>}
    </div>
  )
}
