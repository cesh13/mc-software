'use client'

import {
  DOC_TYPE_LABELS, PAY_FREQUENCY_LABELS, PAY_TYPE_LABELS, PENSION_LABELS, type Employee,
} from '@accounting/shared'
import { FieldsDialog, catalogOptions, optionsOf, withBlank, type PayField, type Values } from '../FieldsDialog'
import { useDepartments, usePositions, useSeesSalaries, type usePayCatalog } from '../use-payroll'

const text = (key: string, label: string, maxLength: number, more: Partial<PayField> = {}) =>
  ({ key, label, kind: 'text', maxLength, ...more }) as PayField
const check = (key: string, label: string, more: Partial<PayField> = {}) => ({ key, label, kind: 'check', ...more }) as PayField

const DEFAULTS: Values = {
  code: '', firstName: '', secondName: '', firstSurname: '', secondSurname: '', marriedSurname: '', docType: '01', docNumber: '',
  nit: '', isssNumber: '', nup: '', birthDate: '', sex: '', phone: '', email: '', address: '', hireDate: '', departmentId: '',
  positionId: '', payType: 'mensual', frequency: 'quincenal', pension: 'COF', bankName: '', bankAccount: '',
  isEventual: false, isForeign: false, skipIsss: false, skipRecalc: false, noAguinaldo: false, hasAlimony: false,
}

export function EmployeeDialog(p: {
  employee: Employee | null
  save: ReturnType<typeof usePayCatalog>['save']
  onClose: () => void
  onSaved: (e: Employee) => void
}) {
  const e = p.employee
  const departments = useDepartments()
  const positions = usePositions()
  const sees = useSeesSalaries()
  const fields: PayField[] = [
    { key: 't1', kind: 'title', label: 'Datos personales' },
    text('code', 'Código', 15, { upper: true, required: true } as Partial<PayField>),
    text('firstName', 'Primer nombre', 40, { required: true }),
    text('secondName', 'Segundo nombre', 40),
    text('firstSurname', 'Primer apellido', 40, { required: true }),
    text('secondSurname', 'Segundo apellido', 40),
    text('marriedSurname', 'Apellido de casada', 40),
    { key: 'docType', label: 'Tipo de documento', kind: 'select', options: optionsOf(DOC_TYPE_LABELS).sort((a, b) => a.value.localeCompare(b.value)) },
    text('docNumber', 'Número de documento', 20),
    text('nit', 'NIT', 17, { hint: 'Solo si no usa el DUI como NIT.' }),
    { key: 'birthDate', label: 'Fecha de nacimiento', kind: 'date' },
    { key: 'sex', label: 'Sexo', kind: 'select', options: withBlank('(sin indicar)', [{ value: 'F', label: 'Femenino' }, { value: 'M', label: 'Masculino' }]) },
    text('phone', 'Teléfono', 30),
    text('email', 'Correo electrónico', 120),
    text('address', 'Dirección', 250, { span: 2 }),
    { key: 't2', kind: 'title', label: 'Trabajo y pago' },
    { key: 'hireDate', label: 'Fecha de ingreso', kind: 'date', required: true },
    { key: 'departmentId', label: 'Departamento', kind: 'select', options: withBlank('(sin departamento)', catalogOptions(departments.data)) },
    { key: 'positionId', label: 'Puesto', kind: 'select', options: withBlank('(sin puesto)', catalogOptions(positions.data)) },
    { key: 'payType', label: 'Forma de salario', kind: 'select', options: optionsOf(PAY_TYPE_LABELS) },
    { key: 'frequency', label: 'Se le paga', kind: 'select', options: optionsOf(PAY_FREQUENCY_LABELS) },
    check('isEventual', 'Servicios sin contrato laboral'),
    text('bankName', 'Banco', 60),
    ...(sees ? [text('bankAccount', 'Cuenta bancaria', 30, { span: 2 })] : []),
    { key: 't3', kind: 'title', label: 'ISSS, AFP y renta' },
    text('isssNumber', 'Número de ISSS', 11),
    { key: 'pension', label: 'AFP', kind: 'select', options: optionsOf(PENSION_LABELS) },
    text('nup', 'NUP', 14),
    check('skipIsss', 'No descontar ISSS', { show: (v) => !v.isEventual }),
    check('skipRecalc', 'Sin recálculo de renta', { show: (v) => !v.isEventual }),
    check('noAguinaldo', 'No recibe aguinaldo', { show: (v) => !v.isEventual }),
    check('hasAlimony', 'Tiene cuota alimenticia'),
    check('isForeign', 'No domiciliado en El Salvador'),
  ]
  const initial = Object.fromEntries(Object.entries(DEFAULTS).map(([k, blank]) => [k, (e?.[k as keyof Employee] as string | boolean | null | undefined) ?? blank]))
  return (
    <FieldsDialog
      title={e ? `Modificar empleado ${e.code}` : 'Agregar empleado'} fields={fields} initial={initial}
      saving={p.save.isPending} error={p.save.error} onClose={p.onClose}
      onSave={async (input) => p.onSaved((await p.save.mutateAsync({ id: e?.id, input })) as Employee)}
    />
  )
}
