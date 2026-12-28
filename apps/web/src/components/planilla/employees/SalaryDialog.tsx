'use client'

import { useState } from 'react'
import type { Employee, PriorIncome, SalaryRow } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { PAY_API, usePay, usePayMutation } from '../use-payroll'

// Salary history of an employee, and the income of the year this program did not pay.
export function SalaryDialog({ employee: e, onClose }: { employee: Employee; onClose: () => void }) {
  const editable = usePermissions().can('pay.salary.manage')
  return (
    <Dialog open wide title={`Sueldos de ${e.code} - ${e.name}`} onClose={onClose} footer={<Button onClick={onClose}>Cerrar (Esc)</Button>}>
      <div className="flex flex-col gap-6">
        <Salaries employee={e} editable={editable} />
        {!e.isEventual && <Prior employee={e} editable={editable} />}
      </div>
    </Dialog>
  )
}

function Salaries({ employee: e, editable }: { employee: Employee; editable: boolean }) {
  const base = `${PAY_API}/employees/${e.id}/salaries`
  const list = usePay<SalaryRow[]>(`/employees/${e.id}/salaries`)
  const [form, setForm] = useState({ effectiveFrom: '', amount: '0.00', reason: '' })
  const from = form.effectiveFrom || (list.data?.length === 0 ? e.hireDate : '')
  const add = usePayMutation((v: object) => apiFetch(base, { json: v }))
  const undo = usePayMutation((id: string) => apiFetch(`${base}/${id}/void`, { method: 'POST' }))
  const submit = () => add.mutate({ ...form, effectiveFrom: from }, { onSuccess: () => setForm({ effectiveFrom: '', amount: '0.00', reason: '' }) })
  return (
    <section className="flex flex-col gap-3">
      {editable && (
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <Field label="Vigente desde"><DateInput autoFocus value={from} onChange={(v) => setForm({ ...form, effectiveFrom: v })} /></Field>
          <Field label={e.payType === 'hora' ? 'Salario por hora' : 'Salario mensual'}><MoneyInput value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} /></Field>
          <Field label="Motivo del cambio"><Input value={form.reason} maxLength={120} placeholder="Ingreso, aumento…" onChange={(ev) => setForm({ ...form, reason: ev.target.value })} /></Field>
          <Button variant="primary" disabled={add.isPending || !from || !form.reason.trim()} onClick={submit}>Agregar sueldo</Button>
        </div>
      )}
      {list.isLoading && <Loading />}
      {(list.error ?? add.error ?? undo.error) != null && <Alert>{errorMessage(list.error ?? add.error ?? undo.error)}</Alert>}
      {list.data?.length === 0 && <Alert kind="warning">Todavía no tiene sueldo: no podrá calcularse su planilla.</Alert>}
      {!!list.data?.length && (
        <Table aria-label="Sueldos">
          <thead><tr><Th>Desde</Th><Th className="text-right">Salario</Th><Th>Motivo</Th><Th>Registrado</Th><Th /></tr></thead>
          <tbody>
            {list.data.map((s) => (
              <tr key={s.id}>
                <Td>{formatDate(s.effectiveFrom)}</Td><MoneyTd value={s.amount} /><Td>{s.reason}</Td><Td>{formatDate(s.createdAt)}</Td>
                <Td className="text-right">{editable && <Button size="sm" variant="ghost" disabled={undo.isPending} onClick={() => undo.mutate(s.id)}>Quitar</Button>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  )
}

function Prior({ employee: e, editable }: { employee: Employee; editable: boolean }) {
  const path = `/employees/${e.id}/prior-income`
  const list = usePay<PriorIncome[]>(path)
  const [form, setForm] = useState({ year: String(new Date().getFullYear()), taxable: '0.00', withheld: '0.00' })
  const save = usePayMutation((v: object) => apiFetch(`${PAY_API}${path}`, { method: 'PUT', json: v }))
  return (
    <section className="flex flex-col gap-3 border-t border-gray-200 pt-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-800">Renta acumulada antes de usar este sistema</h3>
        <p className="text-sm text-gray-600">Lo que ganó y se le retuvo en el año por fuera de estas planillas. Se usa en el recálculo de junio y diciembre.</p>
      </div>
      {editable && (
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <Field label="Año"><Input inputMode="numeric" maxLength={4} value={form.year} onChange={(ev) => setForm({ ...form, year: ev.target.value.replace(/\D/g, '') })} /></Field>
          <Field label="Ingreso gravado"><MoneyInput value={form.taxable} onChange={(v) => setForm({ ...form, taxable: v })} /></Field>
          <Field label="Renta retenida"><MoneyInput value={form.withheld} onChange={(v) => setForm({ ...form, withheld: v })} /></Field>
          <Button disabled={save.isPending || form.year.length !== 4} onClick={() => save.mutate({ ...form, year: Number(form.year) })}>Grabar acumulado</Button>
        </div>
      )}
      {(list.error ?? save.error) != null && <Alert>{errorMessage(list.error ?? save.error)}</Alert>}
      {!!list.data?.length && (
        <Table aria-label="Renta acumulada">
          <thead><tr><Th>Año</Th><Th className="text-right">Ingreso gravado</Th><Th className="text-right">Renta retenida</Th></tr></thead>
          <tbody>{list.data.map((x) => <tr key={x.id}><Td>{x.year}</Td><MoneyTd value={x.taxable} showZero /><MoneyTd value={x.withheld} showZero /></tr>)}</tbody>
        </Table>
      )}
    </section>
  )
}
