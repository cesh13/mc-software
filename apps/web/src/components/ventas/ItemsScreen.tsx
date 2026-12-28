'use client'

import { useMemo, useState } from 'react'
import { LINE_TAX_LABELS, LINE_TAXES, type SaleItem } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { useMhCatalog } from '@/lib/mh-catalog'
import { usePermissions } from '@/lib/permissions'
import { useApiMutation } from '@/lib/use-api'
import { useAccounts } from '@/components/contabilidad/coa/use-coa'
import { FormDialog } from '@/components/inventario/FormDialog'
import { formatCost } from '@/components/inventario/format'
import { cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { rowClass, Table, Td, Th } from '@/components/ui/table'
import { SALES, useSaleItems } from './use-sales'

const SHOWN = 300

// What Facturación needs to know of each product; the product itself is in Inventario.
export function ItemsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const items = useSaleItems()
  const units = useMhCatalog('units')
  const { byId } = useAccounts()
  const [search, setSearch] = useState('')
  const [edit, setEdit] = useState<SaleItem | null>(null)
  const save = useApiMutation((v: { id: string; input: unknown }) => apiFetch(`${SALES}/items/${v.id}`, { method: 'PUT', json: v.input }))
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (items.data ?? []).filter((i) => !q || i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q))
  }, [items.data, search])
  const editable = can('sal.config.manage')
  return (
    <div>
      <PageHeader title="Productos para la venta" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Buscar"><Input type="search" value={search} placeholder="Código o nombre" onChange={(e) => setSearch(e.target.value)} /></Field>
        {rows.length > SHOWN && <span className="text-xs text-gray-500">Se muestran {SHOWN} de {rows.length}. Use la búsqueda.</span>}
      </div>
      {items.isLoading && <Loading />}
      {items.error != null && <Alert>{errorMessage(items.error)}</Alert>}
      {items.data && (
        <Table aria-label="Productos">
          <thead><tr><Th className="w-32">Código</Th><Th>Descripción</Th><Th className="w-32 text-right">Precio sin IVA</Th><Th className="w-28">Impuesto</Th><Th className="w-44">Unidad de Hacienda</Th><Th className="w-36">Cuenta de ventas</Th></tr></thead>
          <tbody>
            {rows.slice(0, SHOWN).map((i) => (
              <tr key={i.id} tabIndex={editable ? 0 : undefined} className={cx(rowClass, editable && 'cursor-pointer')} onClick={() => editable && setEdit(i)} onKeyDown={(e) => editable && e.key === 'Enter' && setEdit(i)}>
                <Td className="font-mono text-xs">{i.code}</Td><Td>{i.name}</Td><Td className="text-right tabular-nums">{i.price ? formatCost(i.price) : ''}</Td>
                <Td>{LINE_TAX_LABELS[i.tax]}</Td><Td>{units.data?.find((u) => u.code === i.unitCode)?.name ?? i.unitCode}</Td>
                <Td className="font-mono text-xs">{i.salesAccountId ? byId.get(i.salesAccountId)?.code : ''}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {edit && (
        <FormDialog key={edit.id} title={`${edit.code} - ${edit.name}`} editing saving={save.isPending} error={save.error} onClose={() => setEdit(null)}
          fields={[
            { key: 'price', label: 'Precio sin IVA', kind: 'text', maxLength: 14 },
            { key: 'tax', label: 'Impuesto', kind: 'select', options: LINE_TAXES.map((t) => ({ value: t, label: LINE_TAX_LABELS[t] })) },
            { key: 'unitCode', label: 'Unidad de Hacienda', kind: 'select', options: (units.data ?? []).map((u) => ({ value: u.code, label: `${u.code} - ${u.name}` })), span: 2 },
            { key: 'salesAccountId', label: 'Cuenta de ventas', kind: 'account', span: 2, hint: 'Vacía: la del tipo de documento, en Configuración.' },
          ]}
          initial={{ price: edit.price ?? '', tax: edit.tax, unitCode: edit.unitCode, salesAccountId: edit.salesAccountId }}
          onSave={async (v) => {
            await save.mutateAsync({ id: edit.id, input: { ...v, price: typeof v.price === 'string' ? v.price.replace(/,/g, '') : null } })
            setEdit(null)
          }} />
      )}
    </div>
  )
}
