'use client'

import { useMemo, useRef, useState } from 'react'
import type { Employee } from '@accounting/shared'
import { usePermissions } from '@/lib/permissions'
import { SetupScreen } from '@/components/contabilidad/entries/SetupScreen'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/form'
import { formatDate, formatMoney } from '@/lib/format'
import { useDepartments, useEmployees, usePayCatalog, useSeesSalaries } from '../use-payroll'
import { EmployeeDialog } from './EmployeeDialog'
import { SalaryDialog } from './SalaryDialog'

const plain = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Mantenimiento de empleados (legacy "Empleados").
export function EmployeesScreen() {
  const { can } = usePermissions()
  const sees = useSeesSalaries()
  const [inactive, setInactive] = useState(false)
  const [text, setText] = useState('')
  const [department, setDepartment] = useState('')
  const [salaryOf, setSalaryOf] = useState<Employee | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const list = useEmployees(inactive)
  const departments = useDepartments()
  const { save, setActive } = usePayCatalog('/employees', 'PUT')

  const rows = useMemo(() => {
    const q = plain(text.trim())
    return list.data?.filter((e) =>
      (!department || e.departmentId === department) && (!q || plain(`${e.code} ${e.name} ${e.docNumber ?? ''}`).includes(q)))
  }, [list.data, text, department])

  return (
    <>
      <SetupScreen<Employee>
        title="Empleados" noun="empleado"
        managePermission={{ create: 'pay.employee.manage', update: 'pay.employee.manage', deactivate: 'pay.employee.deactivate' }}
        deactivateNote="No entrará en planillas nuevas. Si se retira de la empresa, use mejor Liquidaciones."
        rows={rows} loading={list.isLoading} error={list.error}
        emptyMessage={text || department ? 'Ningún empleado coincide con la búsqueda.' : undefined}
        showInactive={inactive} onShowInactive={setInactive} setActive={setActive}
        onSearch={() => searchRef.current?.focus()}
        filters={
          <>
            <div className="w-60"><Input ref={searchRef} aria-label="Buscar empleado" placeholder="Código, nombre o documento" value={text} onChange={(e) => setText(e.target.value)} /></div>
            <div className="w-52"><Select aria-label="Departamento" value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Todos los departamentos</option>
              {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select></div>
          </>
        }
        columns={[
          { label: 'Código', className: 'w-24 font-mono text-xs', render: (e) => e.code },
          { label: 'Nombre', render: (e) => <>{e.name}{e.terminationDate ? <Tag text={`retirado ${formatDate(e.terminationDate)}`} /> : !e.isActive && <Tag text="inactivo" />}</> },
          { label: 'Departamento', className: 'w-40', render: (e) => e.departmentName ?? '' },
          { label: 'Puesto', className: 'w-40', render: (e) => e.positionName ?? '' },
          { label: 'Ingreso', className: 'w-24', render: (e) => formatDate(e.hireDate) },
          ...(sees ? [
            {
              label: 'Sueldo', className: 'w-32 text-right tabular-nums',
              render: (e: Employee) => (e.salary ? `${formatMoney(e.salary)}${e.payType === 'hora' ? ' /h' : ''}` : <span className="text-red-700">sin sueldo</span>),
            },
            {
              label: 'Historial', className: 'w-24 print:hidden',
              render: (e: Employee) => <Button size="sm" aria-label={`Sueldos de ${e.name}`} onClick={() => setSalaryOf(e)}>Sueldos</Button>,
            },
          ] : []),
        ]}
        renderDialog={(state, close, onSaved) => (
          <EmployeeDialog
            employee={state.mode === 'edit' ? state.item : null} save={save} onClose={close}
            onSaved={(e) => {
              onSaved(e)
              // A new employee without a salary cannot be paid: ask for it at once.
              if (state.mode === 'add' && sees && can('pay.salary.manage')) setSalaryOf(e)
            }}
          />
        )}
      />
      {salaryOf && <SalaryDialog employee={salaryOf} onClose={() => setSalaryOf(null)} />}
    </>
  )
}

const Tag = ({ text }: { text: string }) => <span className="ml-2 text-xs italic">({text})</span>
