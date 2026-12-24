'use client'

import { useState } from 'react'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation, useCatalogApi } from '@/lib/use-api'
import { SetupScreen } from '@/components/contabilidad/entries/SetupScreen'
import { FormDialog } from '@/components/inventario/FormDialog'
import { formatCost, parseQtyInput, todayIso } from '@/components/inventario/format'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { SALES, useSaleItems } from './use-sales'

type List = { id: string; code: string; name: string; isActive: boolean }

// Price lists: each customer has one in Cuentas por cobrar › Clientes.
export function PriceListsScreen() {
  const [inactive, setInactive] = useState(false)
  const [open, setOpen] = useState<List | null>(null)
  const lists = useApi<List[]>(`${SALES}/price-lists`, { inactive: inactive ? 1 : undefined })
  const { save, setActive } = useCatalogApi(`${SALES}/price-lists`)
  return (
    <>
      <SetupScreen<List>
        title="Listas de precios" managePermission="sal.price.manage" noun="lista de precios" deactivateNote="Los clientes que la usan pasan al precio general."
        rows={lists.data} loading={lists.isLoading} error={lists.error} showInactive={inactive} onShowInactive={setInactive} setActive={setActive}
        emptyMessage="No hay listas. Todos los clientes usan el precio general de cada producto."
        columns={[
          { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
          { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactiva)</span>}</> },
          { label: 'Precios', className: 'w-32', render: (r) => <Button size="sm" onClick={(e) => { e.stopPropagation(); setOpen(r) }}>Ver precios</Button> },
        ]}
        renderDialog={(state, close, onSaved) => {
          const edit = state.mode === 'edit' ? state.item : null
          return (
            <FormDialog key={edit?.id ?? 'add'} title={`${edit ? 'Modificar' : 'Agregar'} lista de precios`} editing={!!edit} saving={save.isPending} error={save.error} onClose={close}
              fields={[{ key: 'code', label: 'Código', kind: 'text', maxLength: 10, upper: true, required: true }, { key: 'name', label: 'Nombre', kind: 'text', maxLength: 80, required: true }]}
              initial={{ code: edit?.code ?? '', name: edit?.name ?? '' }} onSave={async (v) => onSaved(await save.mutateAsync({ id: edit?.id, input: v }) as List)} />
          )
        }}
      />
      {open && <PricesDialog list={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function PricesDialog({ list, onClose }: { list: List; onClose: () => void }) {
  const { can } = usePermissions()
  const items = useSaleItems()
  const [validFrom, setValidFrom] = useState(todayIso())
  const [search, setSearch] = useState('')
  const [typed, setTyped] = useState<Record<string, string>>({})
  const prices = useApi<Record<string, { price: string; validFrom: string }>>(`${SALES}/price-lists/${list.id}/prices`, { at: validFrom }, { enabled: !!validFrom })
  const save = useApiMutation((v: { itemId: string; price: string }) => apiFetch(`${SALES}/price-lists/${list.id}/prices`, { method: 'PUT', json: { ...v, validFrom } }))
  const q = search.trim().toLowerCase()
  const rows = (items.data ?? []).filter((i) => !q || i.code.toLowerCase().includes(q) || i.name.toLowerCase().includes(q)).slice(0, 100)
  const commit = (itemId: string) => {
    const price = parseQtyInput(typed[itemId] ?? '')
    if (price && validFrom && price !== prices.data?.[itemId]?.price) save.mutate({ itemId, price })
  }
  return (
    <Dialog open wide title={`Precios de ${list.name}`} onClose={onClose} footer={<Button onClick={onClose}>Cerrar (Esc)</Button>}>
      <div className="mb-3 grid grid-cols-2 gap-3">
        <Field label="Vigente desde"><DateInput value={validFrom} onChange={setValidFrom} /></Field>
        <Field label="Buscar"><Input autoFocus type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      </div>
      {save.error != null && <div className="mb-2"><Alert>{errorMessage(save.error)}</Alert></div>}
      {!prices.data ? <Loading /> : (
        <Table aria-label="Precios">
          <thead><tr><Th className="w-28">Código</Th><Th>Descripción</Th><Th className="w-28 text-right">General</Th><Th className="w-32 text-right">Precio sin IVA</Th><Th className="w-24">Desde</Th></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <Td className="font-mono text-xs">{i.code}</Td><Td>{i.name}</Td><Td className="text-right tabular-nums">{i.price && formatCost(i.price)}</Td>
                <Td><Input disabled={!can('sal.price.manage')} inputMode="decimal" className="text-right tabular-nums" aria-label={`Precio de ${i.name}`}
                  value={typed[i.id] ?? prices.data[i.id]?.price ?? ''} onChange={(e) => setTyped({ ...typed, [i.id]: e.target.value })} onBlur={() => commit(i.id)} /></Td>
                <Td>{formatDate(prices.data[i.id]?.validFrom)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Dialog>
  )
}
