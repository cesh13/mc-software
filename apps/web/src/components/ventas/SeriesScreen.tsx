'use client'

import { useState } from 'react'
import { SALE_TYPE_LABELS, SALE_TYPES, type DteEstablishment, type SaleSeries } from '@accounting/shared'
import { usePermissions } from '@/lib/permissions'
import { useApi, useCatalogApi } from '@/lib/use-api'
import { SetupScreen } from '@/components/contabilidad/entries/SetupScreen'
import { FormDialog, type FormField } from '@/components/inventario/FormDialog'
import { DTE, SALES } from './use-sales'

// Series and correlatives, one per document type and point of sale.
export function SeriesScreen() {
  const { can } = usePermissions()
  const [inactive, setInactive] = useState(false)
  const list = useApi<SaleSeries[]>(`${SALES}/series`, { inactive: inactive ? 1 : undefined })
  const places = useApi<DteEstablishment[]>(`${DTE}/establishments`, {}, { enabled: can('dte.settings.view') })
  const { save, setActive } = useCatalogApi(`${SALES}/series`)
  const place = (id: string | null) => places.data?.find((e) => e.id === id)
  const fields: FormField[] = [
    { key: 'code', label: 'Código', kind: 'text', maxLength: 10, upper: true, required: true },
    { key: 'name', label: 'Nombre', kind: 'text', maxLength: 80, required: true },
    { key: 'type', label: 'Tipo de documento', kind: 'select', options: SALE_TYPES.map((t) => ({ value: t, label: SALE_TYPE_LABELS[t] })) },
    { key: 'prefix', label: 'Prefijo', kind: 'text', maxLength: 10 },
    { key: 'nextNumber', label: 'Próximo número', kind: 'text', maxLength: 9, required: true },
    {
      key: 'establishmentId', label: 'Establecimiento', kind: 'select',
      options: [{ value: '', label: '(sin factura electrónica)' }, ...(places.data ?? []).map((e) => ({ value: e.id, label: `${e.code} ${e.pos} - ${e.name}` }))],
    },
  ]
  return (
    <SetupScreen<SaleSeries>
      title="Series" managePermission="sal.config.manage" noun="serie" deactivateNote="No se podrá elegir al facturar."
      rows={list.data} loading={list.isLoading} error={list.error} showInactive={inactive} onShowInactive={setInactive} setActive={setActive}
      columns={[
        { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactiva)</span>}</> },
        { label: 'Tipo de documento', className: 'w-44', render: (r) => SALE_TYPE_LABELS[r.type] },
        { label: 'Próximo número', className: 'w-36 font-mono text-xs', render: (r) => `${r.prefix}${String(r.nextNumber).padStart(6, '0')}` },
        { label: 'Establecimiento', className: 'w-48', render: (r) => place(r.establishmentId)?.name ?? '' },
      ]}
      renderDialog={(state, close, onSaved) => {
        const edit = state.mode === 'edit' ? state.item : null
        return (
          <FormDialog key={edit?.id ?? 'add'} title={`${edit ? 'Modificar' : 'Agregar'} serie`} fields={fields} editing={!!edit} saving={save.isPending} error={save.error}
            initial={{
              code: edit?.code ?? '', name: edit?.name ?? '', type: edit?.type ?? 'C', prefix: edit?.prefix ?? '', nextNumber: String(edit?.nextNumber ?? 1),
              establishmentId: edit?.establishmentId ?? places.data?.[0]?.id ?? '',
            }}
            onClose={close}
            onSave={async (v) => onSaved(await save.mutateAsync({ id: edit?.id, input: { ...v, prefix: v.prefix ?? '', nextNumber: Number(v.nextNumber) } }) as SaleSeries)} />
        )
      }}
    />
  )
}
