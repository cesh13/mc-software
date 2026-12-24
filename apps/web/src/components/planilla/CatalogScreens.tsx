'use client'

import { useState } from 'react'
import { CONCEPT_KIND_LABELS, type PayConcept, type PayDepartment, type PayPosition } from '@accounting/shared'
import { SetupScreen, type SetupColumn, type SetupItem } from '@/components/contabilidad/entries/SetupScreen'
import { useCostCenters } from '@/components/contabilidad/entries/use-gl-setup'
import { FieldsDialog, catalogOptions, withBlank, type PayField, type Values } from './FieldsDialog'
import { useConcepts, useDepartments, usePayCatalog, usePositions } from './use-payroll'

const NOTE = 'Lo ya registrado no cambia, pero no se podrá elegir de nuevo.'

function PayCatalog<T extends SetupItem>(p: {
  path: string; title: string; noun: string
  useRows: (inactive: boolean) => { data: T[] | undefined; isLoading: boolean; error: unknown }
  columns: SetupColumn<T>[]; fields: (item: T | null) => PayField[]; initial: (item: T | null) => Values
}) {
  const [inactive, setInactive] = useState(false)
  const list = p.useRows(inactive)
  const { save, setActive } = usePayCatalog(p.path)
  return (
    <SetupScreen<T>
      title={p.title} noun={p.noun} managePermission="pay.config.manage" deactivateNote={NOTE}
      rows={list.data} loading={list.isLoading} error={list.error}
      showInactive={inactive} onShowInactive={setInactive} setActive={setActive}
      columns={[
        { label: 'Código', className: 'w-28 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>}</> },
        ...p.columns,
      ]}
      renderDialog={(state, close, onSaved) => {
        const item = state.mode === 'edit' ? state.item : null
        return (
          <FieldsDialog
            title={`${item ? 'Modificar' : 'Agregar'} ${p.noun}`} fields={p.fields(item)} initial={p.initial(item)}
            saving={save.isPending} error={save.error} onClose={close}
            onSave={async (input) => onSaved((await save.mutateAsync({ id: item?.id, input })) as T)}
          />
        )
      }}
    />
  )
}

const basic: PayField[] = [
  { key: 'code', label: 'Código', kind: 'text', maxLength: 10, upper: true, required: true },
  { key: 'name', label: 'Nombre', kind: 'text', maxLength: 60, required: true, span: 2 },
]

export function DepartmentsScreen() {
  const centers = useCostCenters()
  const codes = new Map((centers.data ?? []).map((c) => [c.id, `${c.code} - ${c.name}`]))
  return (
    <PayCatalog<PayDepartment>
      path="/departments" title="Departamentos" noun="departamento" useRows={useDepartments}
      columns={[{ label: 'Centro de costo', className: 'w-64', render: (r) => (r.costCenterId ? codes.get(r.costCenterId) ?? '' : '') }]}
      fields={() => [...basic, {
        key: 'costCenterId', label: 'Centro de costo', kind: 'select', span: 3, options: withBlank('(sin centro de costo)', catalogOptions(centers.data)),
      }]}
      initial={(d) => ({ code: d?.code ?? '', name: d?.name ?? '', costCenterId: d?.costCenterId ?? '' })}
    />
  )
}

export function PositionsScreen() {
  return (
    <PayCatalog<PayPosition>
      path="/positions" title="Puestos" noun="puesto" useRows={usePositions} columns={[]}
      fields={() => basic} initial={(d) => ({ code: d?.code ?? '', name: d?.name ?? '' })}
    />
  )
}

const yes = (v: boolean) => (v ? 'Sí' : '')

export function ConceptsScreen() {
  return (
    <PayCatalog<PayConcept>
      path="/concepts" title="Ingresos y descuentos" noun="concepto" useRows={useConcepts}
      columns={[
        { label: 'Clase', className: 'w-32', render: (r) => CONCEPT_KIND_LABELS[r.kind] },
        { label: 'ISSS', className: 'w-16 text-center', render: (r) => yes(r.affectsIsss) },
        { label: 'AFP', className: 'w-16 text-center', render: (r) => yes(r.affectsPension) },
        { label: 'Renta', className: 'w-16 text-center', render: (r) => yes(r.affectsTax) },
        { label: 'Origen', className: 'w-36 text-xs text-gray-500', render: (r) => (r.systemKey ? 'Lo calcula el sistema' : 'Se digita') },
      ]}
      fields={(c) => [
        ...basic.map((f) => ({ ...f, disabled: f.key === 'code' && !!c?.systemKey })),
        {
          key: 'kind', label: 'Clase', kind: 'select', disabled: !!c,
          options: [{ value: 'ingreso', label: 'Ingreso' }, { value: 'descuento', label: 'Descuento' }, ...(c?.kind === 'patronal' ? [{ value: 'patronal', label: 'Aporte patronal' }] : [])],
        },
        { key: 'affectsIsss', label: 'Cuenta para ISSS', kind: 'check', span: 3 },
        { key: 'affectsPension', label: 'Cuenta para AFP', kind: 'check', span: 3 },
        { key: 'affectsTax', label: 'Cuenta para renta', kind: 'check', span: 3 },
      ]}
      initial={(c) => ({
        code: c?.code ?? '', name: c?.name ?? '', kind: c?.kind ?? 'descuento', affectsIsss: c?.affectsIsss ?? false,
        affectsPension: c?.affectsPension ?? false, affectsTax: c?.affectsTax ?? false,
      })}
    />
  )
}
