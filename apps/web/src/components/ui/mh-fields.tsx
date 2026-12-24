'use client'

import { useId } from 'react'
import { useMhCatalog } from '@/lib/mh-catalog'
import { Field, Input, Select } from './form'

type Place = { departmentCode: string; municipalityCode: string; districtCode: string }
const ABROAD = '00'

// Department, municipality and district as Hacienda numbers them since 2024.
export function PlaceFields({ value, onChange }: { value: Place; onChange: (patch: Partial<Place>) => void }) {
  const departments = useMhCatalog('departments')
  const municipalities = useMhCatalog('municipalities')
  const districts = useMhCatalog('districts')
  const { departmentCode: dep } = value
  const inside = (rows: typeof municipalities.data) =>
    dep === ABROAD ? [{ code: ABROAD, name: 'Otro (para extranjeros)' }] : (rows ?? []).filter((r) => r.parent === dep && r.code !== ABROAD)
  const pick = (label: string, key: keyof Place, rows: { code: string; name: string }[], patch: (v: string) => Partial<Place>) => (
    <Field label={label}>
      <Select value={value[key]} disabled={key !== 'departmentCode' && !dep} onChange={(e) => onChange(patch(e.target.value))}>
        <option value="">(sin elegir)</option>
        {/* A code from the old division stays visible until it is changed. */}
        {value[key] && !rows.some((r) => r.code === value[key]) && <option value={value[key]}>{value[key]} (no está en la lista)</option>}
        {rows.map((r) => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)}
      </Select>
    </Field>
  )
  return (
    <>
      {pick('Departamento', 'departmentCode', departments.data ?? [], (v) => ({ departmentCode: v, municipalityCode: v === ABROAD ? ABROAD : '', districtCode: v === ABROAD ? ABROAD : '' }))}
      {pick('Municipio', 'municipalityCode', inside(municipalities.data), (v) => ({ municipalityCode: v }))}
      {pick('Distrito', 'districtCode', inside(districts.data), (v) => ({ districtCode: v }))}
    </>
  )
}

// 826 activities: typed by code or by a word of the name.
export function ActivityField({ value, onChange, className }: { value: string; onChange: (code: string) => void; className?: string }) {
  const id = useId()
  const list = useMhCatalog('activities')
  const name = list.data?.find((a) => a.code === value.trim())?.name
  return (
    <Field label="Actividad económica" className={className} hint={value.trim() ? name ?? (list.data ? 'Ese código no está en la lista de Hacienda.' : '') : 'Escriba el código o una palabra y elija de la lista.'}>
      <Input list={id} value={value} maxLength={60} onChange={(e) => onChange(e.target.value)} />
      <datalist id={id}>{(list.data ?? []).map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
    </Field>
  )
}

export function CountryField({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const list = useMhCatalog('countries')
  return (
    <Field label="País"><Select value={value} onChange={(e) => onChange(e.target.value)}><option value="">(sin elegir)</option>{(list.data ?? []).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select></Field>
  )
}
