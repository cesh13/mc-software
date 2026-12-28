'use client'

import { Field, Select } from '@/components/ui/form'
import { useCatalog } from './use-inventory'

type Props = { value: string; onChange: (id: string) => void }

// Filters shared by the inventory reports. '' means all; inactive ones stay, reports look back.
export function WarehouseFilter({ value, onChange }: Props) {
  const warehouses = useCatalog('warehouses', true)
  return (
    <Field label="Bodega">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Todas</option>
        {(warehouses.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
      </Select>
    </Field>
  )
}

export function GroupFilter({ value, onChange }: Props) {
  const groups = useCatalog('groups', true)
  return (
    <Field label="Grupo">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Todos</option>
        {(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.code} - {g.name}</option>)}
      </Select>
    </Field>
  )
}
