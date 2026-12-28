'use client'

import { useState } from 'react'
import type { Salesperson } from '@accounting/shared'
import { useCatalogApi } from '@/lib/use-api'
import { SetupScreen } from '@/components/contabilidad/entries/SetupScreen'
import { FormDialog } from '@/components/inventario/FormDialog'
import { useSalespeople } from '@/components/ventas/use-sales'
import { AR } from './use-cobros'

// One list for who sells and who collects.
export function SalespeopleScreen() {
  const [inactive, setInactive] = useState(false)
  const list = useSalespeople(inactive)
  const { save, setActive } = useCatalogApi(`${AR}/salespeople`)
  return (
    <SetupScreen<Salesperson>
      title="Vendedores y cobradores" managePermission="ar.terms.manage" noun="vendedor" deactivateNote="No se podrá elegir en documentos nuevos."
      rows={list.data} loading={list.isLoading} error={list.error} showInactive={inactive} onShowInactive={setInactive} setActive={setActive}
      columns={[
        { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>}</> },
      ]}
      renderDialog={(state, close, onSaved) => {
        const edit = state.mode === 'edit' ? state.item : null
        return (
          <FormDialog key={edit?.id ?? 'add'} title={`${edit ? 'Modificar' : 'Agregar'} vendedor`} editing={!!edit} saving={save.isPending} error={save.error} onClose={close}
            fields={[{ key: 'code', label: 'Código', kind: 'text', maxLength: 10, upper: true, required: true }, { key: 'name', label: 'Nombre', kind: 'text', maxLength: 100, required: true }]}
            initial={{ code: edit?.code ?? '', name: edit?.name ?? '' }}
            onSave={async (input) => onSaved(await save.mutateAsync({ id: edit?.id, input }) as Salesperson)} />
        )
      }}
    />
  )
}
