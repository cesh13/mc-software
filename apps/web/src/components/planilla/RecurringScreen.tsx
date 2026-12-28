'use client'

import { useState } from 'react'
import { RECURRING_LABELS, type Recurring } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { FieldsDialog, optionsOf, withBlank, catalogOptions } from './FieldsDialog'
import { RecordsScreen } from './RecordsScreen'
import { typable } from './concepts'
import { useConcepts, useEmployees, usePay, usePayCatalog, usePayMutation, useSeesSalaries, PAY_API } from './use-payroll'

// Préstamos, cuotas y otros descuentos o ingresos que se repiten.
export function RecurringScreen() {
  const { can } = usePermissions()
  const sees = useSeesSalaries()
  const manage = can('pay.recurring.manage')
  const [inactive, setInactive] = useState(false)
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null)
  const list = usePay<Recurring[]>('/recurring', { inactive: inactive ? 1 : undefined })
  const employees = useEmployees()
  const concepts = useConcepts()
  const { save, setActive } = usePayCatalog('/recurring', 'PUT')
  const remove = usePayMutation((id: string) => apiFetch(`${PAY_API}/recurring/${id}/deactivate`, { method: 'POST' }))
  const row = editing === 'new' ? null : editing
  const open = (r: Recurring | 'new') => { save.reset(); setEditing(r) }
  const money = (v: string | null) => (v === null ? '' : formatMoney(v))
  return (
    <>
      <RecordsScreen<Recurring>
        title="Descuentos y préstamos" noun="el descuento o ingreso fijo" emptyMessage="No hay descuentos ni ingresos fijos."
        canManage={manage} list={list} inactive={inactive} onInactive={setInactive}
        dialogOpen={editing !== null} onAdd={() => open('new')} onEdit={sees ? open : undefined}
        onVoid={remove} voidNote="Dejará de aplicarse en las próximas planillas."
        extra={(r) => manage && r && !r.isActive && <Button disabled={setActive.isPending} onClick={() => setActive.mutate({ id: r.id, active: true })}>Reactivar</Button>}
        columns={[
          { label: 'Concepto', render: (r) => <>{r.conceptName}{r.reference && <span className="text-xs text-gray-500"> · {r.reference}</span>}</> },
          { label: 'Cuándo', className: 'w-40', render: (r) => RECURRING_LABELS[r.schedule] },
          { label: 'Desde', className: 'w-24', render: (r) => formatDate(r.startDate) },
          { label: 'Hasta', className: 'w-24', render: (r) => formatDate(r.endDate) },
          ...(sees ? [
            { label: 'Cuota', className: 'w-24 text-right tabular-nums', render: (r: Recurring) => money(r.amount) },
            { label: 'Total', className: 'w-24 text-right tabular-nums', render: (r: Recurring) => money(r.total) },
            { label: 'Aplicado', className: 'w-24 text-right tabular-nums', render: (r: Recurring) => money(r.applied) },
            { label: 'Saldo', className: 'w-24 text-right tabular-nums', render: (r: Recurring) => money(r.balance) },
          ] : []),
        ]}
      />
      {editing && (
        <FieldsDialog
          title={row ? 'Modificar descuento o ingreso fijo' : 'Agregar descuento o ingreso fijo'}
          saving={save.isPending} error={save.error} onClose={() => setEditing(null)}
          initial={{
            employeeId: row?.employeeId ?? '', conceptId: row?.conceptId ?? '', amount: row?.amount ?? '', total: row?.total ?? '',
            schedule: row?.schedule ?? 'cada', startDate: row?.startDate ?? '', endDate: row?.endDate ?? '', reference: row?.reference ?? '',
          }}
          fields={[
            { key: 'employeeId', label: 'Empleado', kind: 'select', required: true, span: 2, options: row ? [{ value: row.employeeId, label: `${row.employeeCode} - ${row.employeeName}` }] : withBlank('(elija un empleado)', catalogOptions(employees.data)) },
            { key: 'conceptId', label: 'Concepto', kind: 'select', required: true, options: row ? [{ value: row.conceptId, label: row.conceptName }] : withBlank('(elija un concepto)', catalogOptions(concepts.data?.filter(typable))) },
            { key: 'amount', label: 'Cuota o monto', kind: 'money', required: true },
            { key: 'total', label: 'Total a descontar', kind: 'money', hint: 'Déjelo en cero si no tiene fin.' },
            { key: 'schedule', label: 'Cuándo se aplica', kind: 'select', options: optionsOf(RECURRING_LABELS) },
            { key: 'startDate', label: 'Desde', kind: 'date', required: true },
            { key: 'endDate', label: 'Hasta', kind: 'date' },
            { key: 'reference', label: 'Referencia', kind: 'text', maxLength: 40 },
          ]}
          onSave={async (v) => {
            const total = typeof v.total === 'string' && /[1-9]/.test(v.total) ? v.total : null
            await save.mutateAsync({ id: row?.id, input: { ...v, total } })
            setEditing(null)
          }}
        />
      )}
    </>
  )
}
