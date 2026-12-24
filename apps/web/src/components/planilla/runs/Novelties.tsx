'use client'

import { useState } from 'react'
import type { Novelty, ParamSet, ParamValues, RunDetail } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Table, Td, Th } from '@/components/ui/table'
import { FieldsDialog, catalogOptions, withBlank, type Option } from '../FieldsDialog'
import { typable } from '../concepts'
import { PAY_API, useConcepts, useEmployees, usePay, usePayMutation } from '../use-payroll'

type Classes = ParamValues['horas_extras']['classes']

// What changes only in this payroll ("Modificación de planilla"): overtime, hours, bonuses, discounts.
export function Novelties({ run, onOpen }: { run: RunDetail; onOpen: (open: boolean) => void }) {
  const { can } = usePermissions()
  const [adding, setAddingState] = useState(false)
  const setAdding = (v: boolean) => { setAddingState(v); onOpen(v) }
  const employees = useEmployees(true)
  const concepts = useConcepts(true)
  const params = usePay<ParamSet[]>('/params')
  const inForce = params.data?.find((p) => p.kind === 'horas_extras' && p.effectiveFrom <= run.dateTo)
  const classes = (inForce?.value as ParamValues['horas_extras'] | undefined)?.classes ?? []
  const remove = usePayMutation((id: string) => apiFetch(`${PAY_API}/runs/${run.id}/novelties/${id}/void`, { method: 'POST' }))
  const editable = can('pay.run.capture') && (run.status === 'borrador' || run.status === 'calculada')
  const nameOf = (id: string) => { const e = employees.data?.find((x) => x.id === id); return e ? `${e.code} - ${e.name}` : '' }
  const conceptName = (n: Novelty) =>
    n.kind === 'hora_extra' ? classes.find((c) => c.code === n.overtimeCode)?.name ?? 'Hora extra'
      : n.kind === 'horas' ? 'Horas trabajadas' : concepts.data?.find((c) => c.id === n.conceptId)?.name ?? ''
  if (!editable && !run.novelties.length) return null
  return (
    <section className="mb-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-800">Novedades de esta planilla</h2>
        {editable && <Button size="sm" onClick={() => setAdding(true)}>Agregar novedad</Button>}
      </div>
      {remove.error != null && <Alert>{errorMessage(remove.error)}</Alert>}
      {run.novelties.length === 0
        ? <p className="text-sm text-gray-500">Sin novedades. Los sueldos, ausencias, vacaciones y descuentos fijos entran solos al calcular.</p>
        : (
          <Table aria-label="Novedades">
            <thead><tr><Th>Empleado</Th><Th>Concepto</Th><Th className="w-24 text-right">Cantidad</Th><Th className="w-28 text-right">Monto</Th><Th>Observación</Th><Th className="w-16" /></tr></thead>
            <tbody>
              {run.novelties.map((n) => (
                <tr key={n.id}>
                  <Td>{nameOf(n.employeeId)}</Td><Td>{conceptName(n)}</Td><Td className="text-right tabular-nums">{n.quantity ?? ''}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(n.amount)}</Td><Td>{n.note ?? ''}</Td>
                  <Td>{editable && <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(n.id)}>Quitar</Button>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      {adding && <NoveltyDialog run={run} classes={classes} onClose={() => setAdding(false)} />}
    </section>
  )
}

function NoveltyDialog({ run, classes, onClose }: { run: RunDetail; classes: Classes; onClose: () => void }) {
  const employees = useEmployees()
  const concepts = useConcepts()
  const add = usePayMutation((v: object) => apiFetch(`${PAY_API}/runs/${run.id}/novelties`, { json: v }))
  const kinds: Option[] = run.type === 'planilla'
    ? [{ value: 'hora_extra', label: 'Horas extras' }, { value: 'concepto', label: 'Ingreso o descuento' }, { value: 'horas', label: 'Horas trabajadas (por hora)' }]
    : [{ value: 'concepto', label: 'Ingreso o descuento' }]
  const allowed = (concepts.data ?? []).filter((c) => typable(c) && (run.type !== 'aguinaldo' || c.systemKey === 'AGUINALDO'))
  const people = (employees.data ?? []).filter((e) => !run.severance || e.id === run.severance.employeeId)
  return (
    <FieldsDialog
      title="Agregar novedad" saving={add.isPending} error={add.error} onClose={onClose}
      initial={{ employeeId: run.severance?.employeeId ?? '', kind: kinds[0]!.value, conceptId: '', overtimeCode: classes[0]?.code ?? '', quantity: '', amount: '', note: '' }}
      fields={[
        { key: 'employeeId', label: 'Empleado', kind: 'select', required: true, span: 2, options: withBlank('(elija un empleado)', catalogOptions(people)) },
        { key: 'kind', label: 'Qué se agrega', kind: 'select', options: kinds },
        { key: 'overtimeCode', label: 'Clase de hora extra', kind: 'select', show: (v) => v.kind === 'hora_extra', options: classes.map((c) => ({ value: c.code, label: `${c.name} (x ${c.multiplier})` })) },
        { key: 'quantity', label: 'Horas', kind: 'text', maxLength: 7, required: true, show: (v) => v.kind !== 'concepto' },
        { key: 'conceptId', label: 'Concepto', kind: 'select', required: true, show: (v) => v.kind === 'concepto', options: withBlank('(elija un concepto)', catalogOptions(allowed)) },
        { key: 'amount', label: 'Monto', kind: 'money', show: (v) => v.kind === 'concepto' },
        { key: 'note', label: 'Observación', kind: 'text', maxLength: 120, span: 3 },
      ]}
      onSave={async (v) => {
        const byConcept = v.kind === 'concepto'
        await add.mutateAsync({
          employeeId: v.employeeId, kind: v.kind, note: v.note, conceptId: byConcept ? v.conceptId : null, amount: byConcept ? v.amount : null,
          overtimeCode: v.kind === 'hora_extra' ? v.overtimeCode : null, quantity: byConcept ? null : v.quantity,
        })
        onClose()
      }}
    />
  )
}
