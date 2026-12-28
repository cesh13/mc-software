'use client'

import { useQuery } from '@tanstack/react-query'
import { FA_NAMESPACE } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { useEntryTypes } from '@/components/contabilidad/entries/use-gl-setup'
import { faKey, useFaMutation } from './use-fixed-assets'

type SettingRow = { key: string; value: unknown }

export function SettingsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const editable = can('core.settings.manage')
  const settings = useQuery<SettingRow[]>({
    queryKey: faKey(empresa.id, 'settings'),
    queryFn: () => apiFetch(`/api/empresa-settings?namespace=${FA_NAMESPACE}`),
  })
  const types = useEntryTypes()
  const save = useFaMutation((v: { key: string; value: unknown }) =>
    apiFetch('/api/empresa-settings', { method: 'PUT', json: { namespace: FA_NAMESPACE, ...v } }))
  const value = (key: string) => settings.data?.find((s) => s.key === key)?.value
  const posts = value('postToGl') !== false
  const error = settings.error ?? types.error ?? save.error
  return (
    <div className="max-w-xl">
      <PageHeader title="Configuración de activo fijo" subtitle={empresa.name} />
      {settings.isLoading && <Loading />}
      {settings.data && (
        <div className="flex flex-col gap-4">
          <Checkbox
            label="Contabilizar la depreciación" checked={posts} disabled={!editable}
            onChange={(e) => save.mutate({ key: 'postToGl', value: e.target.checked })}
          />
          {posts && !value('entryTypeId') && <Alert kind="warning">Elija el tipo de partida: sin él no se puede generar la depreciación.</Alert>}
          <Field label="Tipo de partida para la depreciación">
            <Select value={(value('entryTypeId') as string | null) ?? ''} disabled={!editable || !posts}
              onChange={(e) => save.mutate({ key: 'entryTypeId', value: e.target.value || null })}>
              <option value="">(sin elegir)</option>
              {(types.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} - {t.name}</option>)}
            </Select>
          </Field>
          <Field label="Detalle de la partida">
            <Select value={String(value('postMode') ?? 'agrupada')} disabled={!editable || !posts}
              onChange={(e) => save.mutate({ key: 'postMode', value: e.target.value })}>
              <option value="agrupada">Un renglón por cuenta y centro de costo</option>
              <option value="por_activo">Dos renglones por activo, como el sistema anterior</option>
            </Select>
          </Field>
          <Checkbox
            label="Depreciar el mes en que se retira un activo" checked={value('depreciateRetirementMonth') !== false} disabled={!editable}
            onChange={(e) => save.mutate({ key: 'depreciateRetirementMonth', value: e.target.checked })}
          />
          {!editable && <Alert kind="info">Solo quien administra la configuración de la empresa puede cambiar estos valores.</Alert>}
        </div>
      )}
      {error != null && <div className="mt-3"><Alert>{errorMessage(error)}</Alert></div>}
    </div>
  )
}
