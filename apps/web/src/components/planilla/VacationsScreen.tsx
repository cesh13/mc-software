'use client'

import { useState } from 'react'
import type { Vacation } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { FieldsDialog, catalogOptions, withBlank } from './FieldsDialog'
import { RecordsScreen } from './RecordsScreen'
import { PAY_API, useEmployees, usePay, usePayMutation } from './use-payroll'

export function VacationsScreen() {
  const { can } = usePermissions()
  const [inactive, setInactive] = useState(false)
  const [adding, setAdding] = useState(false)
  const list = usePay<Vacation[]>('/vacations', { inactive: inactive ? 1 : undefined })
  const employees = useEmployees()
  const add = usePayMutation((v: object) => apiFetch(`${PAY_API}/vacations`, { json: v }))
  const remove = usePayMutation((id: string) => apiFetch(`${PAY_API}/vacations/${id}/void`, { method: 'POST' }))
  return (
    <>
      <RecordsScreen<Vacation>
        title="Vacaciones" noun="la vacación" emptyMessage="No hay vacaciones registradas."
        canManage={can('pay.employee.manage')} list={list} inactive={inactive} onInactive={setInactive}
        dialogOpen={adding} onAdd={() => { add.reset(); setAdding(true) }}
        onVoid={remove} voidNote="Una vacación ya pagada en una planilla cerrada no se puede anular."
        columns={[
          { label: 'Período de servicio', className: 'w-52', render: (v) => `${formatDate(v.serviceFrom)} al ${formatDate(v.serviceTo)}` },
          { label: 'Sale', className: 'w-24', render: (v) => formatDate(v.startDate) },
          { label: 'Días', className: 'w-16 text-right', render: (v) => v.days },
          { label: 'Pago', className: 'w-28', render: (v) => (v.isPaid ? 'Pagada' : 'Pendiente') },
        ]}
      />
      {adding && (
        <FieldsDialog
          title="Agregar vacación" saving={add.isPending} error={add.error} onClose={() => setAdding(false)}
          initial={{ employeeId: '', serviceFrom: '', serviceTo: '', startDate: '', days: '15' }}
          fields={[
            { key: 'employeeId', label: 'Empleado', kind: 'select', required: true, span: 3, options: withBlank('(elija un empleado)', catalogOptions(employees.data)) },
            { key: 'serviceFrom', label: 'Año trabajado desde', kind: 'date', required: true },
            { key: 'serviceTo', label: 'Año trabajado hasta', kind: 'date', required: true },
            { key: 'startDate', label: 'Primer día de vacación', kind: 'date', required: true },
            { key: 'days', label: 'Días', kind: 'text', numeric: true, maxLength: 2, required: true },
          ]}
          onSave={async (v) => {
            await add.mutateAsync({ ...v, days: Number(v.days) })
            setAdding(false)
          }}
        />
      )}
    </>
  )
}
