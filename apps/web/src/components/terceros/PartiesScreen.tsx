'use client'

import { useRef, useState } from 'react'
import { PARTY_CODE_MAX, PARTY_KIND_LABELS, PARTY_KINDS, type Party, type PartyRole } from '@accounting/shared'
import { useDebounced } from '@/lib/use-debounced'
import { Input, Select } from '@/components/ui/form'
import { ActivityField, CountryField, PlaceFields } from '@/components/ui/mh-fields'
import { SetupScreen } from '@/components/contabilidad/entries/SetupScreen'
import { FormDialog, type FormField } from '@/components/inventario/FormDialog'
import { useParties, usePartyMutations } from './use-parties'

const FIELDS: FormField[] = [
  { key: 'code', label: 'Código', kind: 'text', maxLength: PARTY_CODE_MAX, upper: true, required: true },
  { key: 'kind', label: 'Tipo de persona', kind: 'select', options: PARTY_KINDS.map((k) => ({ value: k, label: PARTY_KIND_LABELS[k] })) },
  { key: 'name', label: 'Nombre o razón social', kind: 'text', maxLength: 200, required: true, span: 2 },
  { key: 'tradeName', label: 'Nombre comercial', kind: 'text', maxLength: 200, span: 2 },
  { key: 'isCustomer', label: 'Es cliente', kind: 'check' },
  { key: 'isSupplier', label: 'Es proveedor', kind: 'check' },
  { key: 'nrc', label: 'NRC', kind: 'text', maxLength: 25 },
  { key: 'nit', label: 'NIT', kind: 'text', maxLength: 25 },
  { key: 'dui', label: 'DUI', kind: 'text', maxLength: 25 },
  { key: 'phone', label: 'Teléfono', kind: 'text', maxLength: 40 },
  { key: 'email', label: 'Correo', kind: 'text', maxLength: 120, span: 2 },
  {
    key: 'activity', label: 'Actividad económica', kind: 'custom', keys: ['economicActivityCode'],
    render: (text, set) => <ActivityField className="col-span-2" value={text('economicActivityCode')} onChange={(economicActivityCode) => set({ economicActivityCode })} />,
  },
  {
    key: 'place', label: 'Ubicación', kind: 'custom', keys: ['departmentCode', 'municipalityCode', 'districtCode', 'countryCode'],
    render: (text, set) => (
      <>
        <PlaceFields value={{ departmentCode: text('departmentCode'), municipalityCode: text('municipalityCode'), districtCode: text('districtCode') }} onChange={set} />
        <CountryField value={text('countryCode')} onChange={(countryCode) => set({ countryCode })} />
      </>
    ),
  },
  { key: 'address', label: 'Dirección', kind: 'text', maxLength: 250, span: 2 },
  { key: 'isForeign', label: 'Es extranjero', kind: 'check' },
  { key: 'isLargeTaxpayer', label: 'Es gran contribuyente', kind: 'check' },
  { key: 'passport', label: 'Pasaporte', kind: 'text', maxLength: 25 },
  { key: 'foreignId', label: 'Documento de extranjero', kind: 'text', maxLength: 25 },
]

const LIMIT = 200

// Clientes y proveedores: one master for both roles (module parties).
export function PartiesScreen() {
  const [showInactive, setShowInactive] = useState(false)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<PartyRole | ''>('')
  const searchRef = useRef<HTMLInputElement>(null)
  const q = useDebounced(search.trim())
  const list = useParties({ q: q || undefined, role: role || undefined, status: showInactive ? 'all' : 'active', limit: LIMIT })
  const { save, setActive } = usePartyMutations()
  const total = list.data?.total ?? 0
  return (
    <SetupScreen<Party>
      title="Clientes y proveedores"
      managePermission={{ create: 'pty.party.create', update: 'pty.party.update', deactivate: 'pty.party.deactivate' }}
      noun="tercero"
      deactivateNote="No se podrá elegir en documentos nuevos."
      rows={list.data?.items}
      loading={list.isLoading}
      error={list.error}
      showInactive={showInactive}
      onShowInactive={setShowInactive}
      setActive={setActive}
      onSearch={() => searchRef.current?.focus()}
      emptyMessage={q || role ? 'Ningún cliente o proveedor coincide con la búsqueda.' : undefined}
      filters={
        <>
          <Input ref={searchRef} type="search" className="!w-72" aria-label="Buscar" placeholder="Código, nombre, NRC o NIT"
            value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="!w-40" aria-label="Mostrar" value={role} onChange={(e) => setRole(e.target.value as PartyRole | '')}>
            <option value="">Todos</option>
            <option value="customer">Clientes</option>
            <option value="supplier">Proveedores</option>
          </Select>
          {total > LIMIT && <span className="text-xs text-gray-500">Se muestran {LIMIT} de {total}. Use la búsqueda.</span>}
        </>
      }
      columns={[
        { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
        {
          label: 'Nombre',
          render: (r) => <>{r.name}{r.tradeName && <span className="text-gray-500"> · {r.tradeName}</span>}{!r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>}</>,
        },
        { label: 'NRC', className: 'w-24 tabular-nums', render: (r) => r.nrc ?? '' },
        { label: 'NIT o DUI', className: 'w-36 tabular-nums', render: (r) => r.nit ?? r.dui ?? '' },
        { label: 'Teléfono', className: 'w-24', render: (r) => r.phone ?? '' },
        { label: 'Cliente', className: 'w-16 text-center', render: (r) => (r.isCustomer ? 'Sí' : '') },
        { label: 'Proveedor', className: 'w-20 text-center', render: (r) => (r.isSupplier ? 'Sí' : '') },
      ]}
      renderDialog={(state, close, onSaved) => {
        const edit = state.mode === 'edit' ? state.item : null
        return (
          <FormDialog
            key={edit?.id ?? 'add'}
            title={edit ? `Modificar ${edit.code}` : 'Agregar cliente o proveedor'}
            fields={FIELDS}
            editing={!!edit}
            saving={save.isPending}
            error={save.error}
            initial={{
              code: edit?.code ?? '', kind: edit?.kind ?? 'company', name: edit?.name ?? '', tradeName: edit?.tradeName ?? '',
              isCustomer: edit?.isCustomer ?? role === 'customer', isSupplier: edit?.isSupplier ?? role === 'supplier',
              nrc: edit?.nrc ?? '', nit: edit?.nit ?? '', dui: edit?.dui ?? '', phone: edit?.phone ?? '',
              email: edit?.email ?? '', economicActivityCode: edit?.economicActivityCode ?? '', departmentCode: edit?.departmentCode ?? '',
              municipalityCode: edit?.municipalityCode ?? '', districtCode: edit?.districtCode ?? '', countryCode: edit?.countryCode ?? '', address: edit?.address ?? '', isForeign: edit?.isForeign ?? false,
              isLargeTaxpayer: edit?.isLargeTaxpayer ?? false,
              passport: edit?.passport ?? '', foreignId: edit?.foreignId ?? '',
            }}
            onClose={close}
            onSave={async (values) => onSaved(await save.mutateAsync({ id: edit?.id, input: values }))}
          />
        )
      }}
    />
  )
}
