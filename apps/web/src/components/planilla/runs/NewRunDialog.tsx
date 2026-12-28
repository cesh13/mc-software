'use client'

import { MONTH_NAMES, SEVERANCE_LABELS, type PayRunInput, type RunDetail, type RunType } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { useWorkPeriod } from '@/lib/work-period'
import { FieldsDialog, catalogOptions, optionsOf, withBlank, type PayField, type Values } from '../FieldsDialog'
import { PAY_API, useEmployees, usePayMutation } from '../use-payroll'

const today = () => new Date().toLocaleDateString('en-CA') // AAAA-MM-DD, local date
const months = MONTH_NAMES.map((m, i) => ({ value: String(i + 1).padStart(2, '0'), label: m.charAt(0) + m.slice(1).toLowerCase() }))
const FORTNIGHTS = [
  { value: '1', label: '1.ª quincena' }, { value: '2', label: '2.ª quincena' }, { value: '0', label: 'Mes completo (empleados mensuales)' },
]
const TITLES: Record<RunType, string> = { planilla: 'Generar planilla', aguinaldo: 'Generar aguinaldo', liquidacion: 'Generar liquidación' }

function toInput(type: RunType, v: Values): PayRunInput {
  const payDate = String(v.payDate ?? '')
  if (type === 'planilla') return { type, period: `${v.year}-${v.month}`, fortnight: Number(v.fortnight) as 0 | 1 | 2, payDate }
  if (type === 'aguinaldo') return { type, year: Number(v.year), payDate }
  return {
    type, payDate,
    severance: {
      employeeId: String(v.employeeId), reason: v.reason as keyof typeof SEVERANCE_LABELS, date: String(v.date), pendingDays: Number(v.pendingDays ?? 0),
      vacationFrom: v.vacationFrom as string | null, includeVacation: !!v.includeVacation, includeAguinaldo: !!v.includeAguinaldo, chargeLoans: !!v.chargeLoans,
    },
  }
}

export function NewRunDialog({ type, onClose, onCreated }: { type: RunType; onClose: () => void; onCreated: (id: string) => void }) {
  const [period] = useWorkPeriod()
  const employees = useEmployees()
  const create = usePayMutation((v: PayRunInput) => apiFetch<RunDetail>(`${PAY_API}/runs`, { json: v }))
  const year: PayField = { key: 'year', label: 'Año', kind: 'text', numeric: true, maxLength: 4, required: true }
  const payDate: PayField = { key: 'payDate', label: 'Fecha de pago', kind: 'date', required: true }
  const fields: Record<RunType, PayField[]> = {
    planilla: [
      { key: 'fortnight', label: 'Planilla de', kind: 'select', options: FORTNIGHTS },
      { key: 'month', label: 'Mes', kind: 'select', options: months }, year, payDate,
    ],
    aguinaldo: [year, payDate],
    liquidacion: [
      { key: 'employeeId', label: 'Empleado', kind: 'select', required: true, span: 2, options: withBlank('(elija un empleado)', catalogOptions(employees.data)) },
      { key: 'reason', label: 'Motivo del retiro', kind: 'select', options: optionsOf(SEVERANCE_LABELS) },
      { key: 'date', label: 'Último día de trabajo', kind: 'date', required: true }, payDate,
      { key: 'pendingDays', label: 'Días de sueldo pendientes', kind: 'text', maxLength: 5 },
      { key: 'vacationFrom', label: 'Vacación pendiente desde', kind: 'date', hint: 'Vacío: desde la última vacación o el ingreso.', show: (v) => !!v.includeVacation },
      { key: 'includeVacation', label: 'Pagar vacación proporcional', kind: 'check', span: 3 },
      { key: 'includeAguinaldo', label: 'Pagar aguinaldo proporcional', kind: 'check', span: 3 },
      { key: 'chargeLoans', label: 'Descontar saldo de préstamos', kind: 'check', span: 3 },
    ],
  }
  return (
    <FieldsDialog
      title={TITLES[type]} saveLabel="Generar" fields={fields[type]} saving={create.isPending} error={create.error} onClose={onClose}
      initial={{
        fortnight: '1', month: period.slice(5), year: period.slice(0, 4), payDate: today(), employeeId: '', reason: 'renuncia', date: '',
        pendingDays: '0', vacationFrom: '', includeVacation: true, includeAguinaldo: true, chargeLoans: true,
      }}
      onSave={async (v) => onCreated((await create.mutateAsync(toInput(type, v))).id)}
    />
  )
}
