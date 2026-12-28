'use client'

import { useState } from 'react'
import { ABSENCE_LABELS, type Absence } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { FieldsDialog, catalogOptions, optionsOf, withBlank } from './FieldsDialog'
import { RecordsScreen } from './RecordsScreen'
import { PAY_API, useEmployees, usePay, usePayMutation } from './use-payroll'

// Incapacidades, permisos, ausencias, suspensiones y llegadas tarde.
export function AbsencesScreen() {
  const { can } = usePermissions()
  const [inactive, setInactive] = useState(false)
  const [adding, setAdding] = useState(false)
  const list = usePay<Absence[]>('/absences', { inactive: inactive ? 1 : undefined })
  const employees = useEmployees()
  const add = usePayMutation((v: object) => apiFetch(`${PAY_API}/absences`, { json: v }))
  const remove = usePayMutation((id: string) => apiFetch(`${PAY_API}/absences/${id}/void`, { method: 'POST' }))
  return (
    <>
      <RecordsScreen<Absence>
        title="Ausencias e incapacidades" noun="la ausencia" emptyMessage="No hay ausencias registradas."
        canManage={can('pay.employee.manage')} list={list} inactive={inactive} onInactive={setInactive}
        dialogOpen={adding} onAdd={() => { add.reset(); setAdding(true) }}
        onVoid={remove} voidNote="Las planillas ya cerradas no cambian."
        columns={[
          { label: 'Clase', className: 'w-44', render: (a) => ABSENCE_LABELS[a.kind] },
          { label: 'Desde', className: 'w-24', render: (a) => formatDate(a.dateFrom) },
          { label: 'Hasta', className: 'w-24', render: (a) => formatDate(a.dateTo) },
          { label: 'Minutos', className: 'w-20 text-right', render: (a) => (a.kind === 'tardanza' ? a.minutes : '') },
          { label: 'Observación', render: (a) => a.note ?? '' },
        ]}
      />
      {adding && (
        <FieldsDialog
          title="Agregar ausencia" saving={add.isPending} error={add.error} onClose={() => setAdding(false)}
          initial={{ employeeId: '', kind: 'incapacidad', dateFrom: '', dateTo: '', minutes: '', note: '' }}
          fields={[
            { key: 'employeeId', label: 'Empleado', kind: 'select', required: true, span: 2, options: withBlank('(elija un empleado)', catalogOptions(employees.data)) },
            { key: 'kind', label: 'Clase', kind: 'select', options: optionsOf(ABSENCE_LABELS) },
            { key: 'dateFrom', label: 'Desde', kind: 'date', required: true },
            { key: 'dateTo', label: 'Hasta', kind: 'date', required: true, show: (v) => v.kind !== 'tardanza' },
            { key: 'minutes', label: 'Minutos tarde', kind: 'text', numeric: true, maxLength: 4, required: true, show: (v) => v.kind === 'tardanza' },
            { key: 'note', label: 'Observación', kind: 'text', maxLength: 120, span: 3 },
          ]}
          onSave={async (v) => {
            const late = v.kind === 'tardanza'
            await add.mutateAsync({ ...v, dateTo: late ? v.dateFrom : v.dateTo, minutes: late ? Number(v.minutes) : 0 })
            setAdding(false)
          }}
        />
      )}
    </>
  )
}
