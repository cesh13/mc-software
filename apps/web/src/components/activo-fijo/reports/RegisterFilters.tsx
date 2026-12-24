'use client'

import { FA_GROUP_LABELS, FA_GROUPS, type FaGroupBy, type FaRegister } from '@accounting/shared'
import { DateInput } from '@/components/ui/date-input'
import { Field, Select } from '@/components/ui/form'
import { useFaCatalog, useFaReport, type FaCatalog } from '../use-fixed-assets'

export type RegisterFilter = {
  at: string; groupBy: FaGroupBy; categoryId: string; locationId: string; custodianId: string; type: string; status: string
}

export const useRegister = (f: RegisterFilter) =>
  useFaReport<FaRegister>('register', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v || undefined])), !!f.at)

export function CatalogFilter(p: { catalog: FaCatalog; label: string; value: string; onChange: (id: string) => void }) {
  const list = useFaCatalog(p.catalog, true)
  return (
    <Field label={p.label}>
      <Select value={p.value} onChange={(e) => p.onChange(e.target.value)}>
        <option value="">{p.catalog === 'custodians' ? 'Todos' : 'Todas'}</option>
        {(list.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.code} - {x.name}</option>)}
      </Select>
    </Field>
  )
}

export function RegisterFilters({ f, onChange }: { f: RegisterFilter; onChange: (f: RegisterFilter) => void }) {
  const set = (patch: Partial<RegisterFilter>) => onChange({ ...f, ...patch })
  return (
    <>
      <Field label="Al"><DateInput value={f.at} onChange={(at) => set({ at })} /></Field>
      <Field label="Agrupar por">
        <Select value={f.groupBy} onChange={(e) => set({ groupBy: e.target.value as FaGroupBy })}>
          {FA_GROUPS.map((g) => <option key={g} value={g}>{FA_GROUP_LABELS[g]}</option>)}
        </Select>
      </Field>
      <CatalogFilter catalog="categories" label="Clasificación" value={f.categoryId} onChange={(categoryId) => set({ categoryId })} />
      <CatalogFilter catalog="locations" label="Área o ubicación" value={f.locationId} onChange={(locationId) => set({ locationId })} />
      <CatalogFilter catalog="custodians" label="Responsable" value={f.custodianId} onChange={(custodianId) => set({ custodianId })} />
      <Field label="Tipo de activo">
        <Select value={f.type} onChange={(e) => set({ type: e.target.value })}>
          <option value="">Todos</option><option value="depreciable">Depreciables</option><option value="no_depreciable">No depreciables</option>
        </Select>
      </Field>
      <Field label="Estado">
        <Select value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">Todos</option><option value="vigente">En depreciación</option><option value="depreciado">Totalmente depreciados</option>
        </Select>
      </Field>
    </>
  )
}
