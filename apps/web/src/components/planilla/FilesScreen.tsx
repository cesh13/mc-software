'use client'

import { useState } from 'react'
import type { PayExportFile } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { saveBlob } from '@/lib/download'
import { useEmpresa } from '@/lib/empresa'
import { formatMoney } from '@/lib/format'
import { useWorkPeriod } from '@/lib/work-period'
import { Button } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { PAY_API, usePayMutation, useRuns, useSeesSalaries } from './use-payroll'

const MONTHLY = [
  { kind: 'planilla_unica', title: 'Planilla Única (ISSS y AFP)', does: 'Archivo para cargar en el portal de la Planilla Única del mes elegido.' },
  { kind: 'renta_mensual', title: 'Renta retenida del mes', does: 'Detalle por empleado, de apoyo para llenar el F14. No es el anexo oficial.' },
] as const

// Files for the ISSS, the AFP, Hacienda and the bank, from closed payrolls.
export function FilesScreen() {
  const { empresa } = useEmpresa()
  const sees = useSeesSalaries()
  const [period, setPeriod] = useWorkPeriod()
  const [runId, setRunId] = useState('')
  const year = period.slice(0, 4)
  const runs = [...(useRuns('planilla', year).data ?? []), ...(useRuns('aguinaldo', year).data ?? []), ...(useRuns('liquidacion', year).data ?? [])]
    .filter((r) => r.status === 'cerrada')
  const make = usePayMutation((v: object) => apiFetch<PayExportFile>(`${PAY_API}/reports/files`, { json: v }))
  // The BOM would break the official layouts, so the file goes out as plain UTF-8.
  const run = (v: object) => make.mutate(v, { onSuccess: (f) => saveBlob(new Blob([f.content], { type: 'text/csv;charset=utf-8' }), f.fileName) })
  const file = make.data
  if (!sees) return <Alert kind="info">Estos archivos llevan sueldos. Pida el permiso para ver sueldos a quien administra los usuarios.</Alert>
  return (
    <div className="max-w-3xl">
      <PageHeader title="Archivos de ISSS, AFP, renta y banco" subtitle={empresa.name} />
      <div className="mb-4"><Field label="Mes" className="w-72"><PeriodInput value={period} onChange={setPeriod} /></Field></div>
      <div className="flex flex-col gap-3">
        {MONTHLY.map((f) => <Item key={f.kind} title={f.title} does={f.does} busy={make.isPending} onMake={() => run({ kind: f.kind, period })} />)}
        <Item title={`Informe anual de renta F910 (${year})`} does="Todo lo pagado y retenido en el año, para el informe anual de retenciones." busy={make.isPending} onMake={() => run({ kind: 'f910', year: Number(year) })} />
        <Item title="Depósito en el banco" does="Cuenta, nombre y líquido de cada empleado de una planilla cerrada." busy={make.isPending || !runId} onMake={() => run({ kind: 'banco', runId })}>
          <Field label="Planilla" className="mt-2 w-72">
            <Select value={runs.some((r) => r.id === runId) ? runId : ''} onChange={(e) => setRunId(e.target.value)}>
              <option value="">{runs.length ? '(elija una planilla)' : '(no hay planillas cerradas)'}</option>
              {runs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </Select>
          </Field>
        </Item>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        {make.error != null && <Alert>{errorMessage(make.error)}</Alert>}
        {file && !make.isPending && make.error == null && (
          <>
            <Alert kind="success">Se descargó {file.fileName}: {file.rows} {file.rows === 1 ? 'empleado' : 'empleados'}, total {formatMoney(file.total)}.</Alert>
            {file.warnings.length > 0 && <Alert kind="warning"><p className="mb-1 font-medium">Revise antes de presentarlo:</p><ul className="list-inside list-disc">{file.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Alert>}
          </>
        )}
      </div>
    </div>
  )
}

function Item(p: { title: string; does: string; busy: boolean; onMake: () => void; children?: React.ReactNode }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 bg-white p-3">
      <div><h2 className="text-sm font-semibold text-gray-900">{p.title}</h2><p className="text-sm text-gray-600">{p.does}</p>{p.children}</div>
      <Button disabled={p.busy} onClick={p.onMake}>Generar archivo</Button>
    </section>
  )
}
