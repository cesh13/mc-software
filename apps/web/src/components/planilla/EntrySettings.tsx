'use client'

import { useEffect, useState } from 'react'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { useEntryTypes } from '@/components/contabilidad/entries/use-gl-setup'
import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { usePayMutation } from './use-payroll'

type SettingRow = { key: string; value: unknown }

// Settings of the module for the active empresa: entry and ISSS numbers.
export function EntrySettings() {
  const { empresa } = useEmpresa()
  const editable = usePermissions().can('core.settings.manage')
  const settings = useQuery<SettingRow[]>({
    queryKey: ['pay', empresa.id, 'settings'], queryFn: () => apiFetch('/api/empresa-settings?namespace=payroll'),
  })
  const types = useEntryTypes()
  const save = usePayMutation((v: SettingRow) => apiFetch('/api/empresa-settings', { method: 'PUT', json: { namespace: 'payroll', ...v } }))
  const value = (key: string) => (settings.data?.find((s) => s.key === key)?.value as string | null | undefined) ?? ''
  const error = settings.error ?? save.error
  if (!settings.data) return error != null ? <Alert>{errorMessage(error)}</Alert> : null
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Tipo de partida">
          <Select value={value('entryTypeId')} disabled={!editable} onChange={(e) => save.mutate({ key: 'entryTypeId', value: e.target.value || null })}>
            <option value="">(sin elegir)</option>
            {(types.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} - {t.name}</option>)}
          </Select>
        </Field>
        <Field label="Cuenta del líquido a pagar">
          <AccountPicker detailOnly disabled={!editable} value={value('netAccountId') || null} onChange={(a) => save.mutate({ key: 'netAccountId', value: a?.id ?? null })} ariaLabel="Cuenta del líquido a pagar" />
        </Field>
        <Digits label="Número patronal del ISSS" max={9} saved={value('employerIsss')} disabled={!editable} onSave={(v) => save.mutate({ key: 'employerIsss', value: v })} />
        <Digits label="Centro de trabajo del ISSS" max={3} saved={value('workCenter')} disabled={!editable} onSave={(v) => save.mutate({ key: 'workCenter', value: v })} />
      </div>
      {!editable && <Alert kind="info">Estos cuatro datos los cambia quien administra la configuración de la empresa.</Alert>}
      {error != null && <Alert>{errorMessage(error)}</Alert>}
    </div>
  )
}

// Saves on leaving the field, only when it changed.
function Digits(p: { label: string; max: number; saved: string; disabled: boolean; onSave: (v: string) => void }) {
  const [text, setText] = useState(p.saved)
  useEffect(() => setText(p.saved), [p.saved])
  return (
    <Field label={p.label} hint={`${p.max} dígitos.`}>
      <Input inputMode="numeric" maxLength={p.max} disabled={p.disabled} value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, ''))} onBlur={() => text !== p.saved && p.onSave(text)} />
    </Field>
  )
}
