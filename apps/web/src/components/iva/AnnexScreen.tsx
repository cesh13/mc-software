'use client'

import { useState } from 'react'
import { periodLabel, type AnnexInfo, type AnnexResult, type AnnexRun } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { saveBlob } from '@/lib/download'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useWorkPeriod } from '@/lib/work-period'
import { Button, cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { AnnexPreview } from './AnnexPreview'
import { encodeText } from './files'
import { RatesNotice } from './RatesNotice'
import { TAX_API, useTaxMutation, useTaxQuery } from './use-tax'

// "Generar Archivos del IVA": one file per annex, reviewed before it is handed out.
export function AnnexScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [id, setId] = useState('1')
  const [ask, setAsk] = useState(false)
  const list = useTaxQuery<AnnexInfo[]>('/annexes')
  const runs = useTaxQuery<AnnexRun[]>('/annexes/runs', { period })
  const annex = useTaxQuery<AnnexResult>(`/annexes/${id}`, { period })
  const run = useTaxMutation(() => apiFetch<AnnexResult>(`${TAX_API}/annexes/${id}/generate`, { json: { period } }))
  const blocking = annex.data?.issues.filter((i) => i.blocking).length ?? 0
  const generate = async () => {
    setAsk(false)
    try { const f = await run.mutateAsync(undefined); saveBlob(encodeText(f.content, f.encoding), f.fileName) } catch { /* shown below */ }
  }
  return (
    <div>
      <PageHeader title="Generar archivos del IVA" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Mes de trabajo"><PeriodInput value={period} onChange={(p) => { setPeriod(p); run.reset() }} /></Field>
        {can('tax.annex.export') && (
          <Button variant="primary" disabled={!annex.data?.rows.length || run.isPending} onClick={() => (blocking ? setAsk(true) : void generate())}>Generar archivo</Button>
        )}
      </div>
      <div className="mb-3 flex flex-col gap-2">
        <RatesNotice />
        {(run.error ?? list.error ?? annex.error) != null && <Alert>{errorMessage(run.error ?? list.error ?? annex.error)}</Alert>}
        {run.data && <Alert kind="success">Archivo {run.data.fileName} descargado, con {run.data.rows.length} filas.</Alert>}
      </div>
      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <nav aria-label="Archivos" className="flex flex-col gap-1">
          {(list.data ?? []).map((a) => {
            const r = runs.data?.find((x) => x.annex === a.id)
            return (
              <button key={a.id} type="button" aria-current={a.id === id} onClick={() => { setId(a.id); run.reset() }}
                className={cx('rounded-md border px-3 py-2 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                  a.id === id ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50')}>
                <span className="block font-medium text-gray-900">{a.label}</span>
                {r && (
                  <span className={cx('text-xs', r.changed ? 'font-medium text-amber-800' : 'text-gray-500')}>
                    {r.changed ? 'Los libros cambiaron: genérelo otra vez' : `Generado el ${formatDate(r.generatedAt)}`}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
        {annex.isLoading && <Loading />}
        {annex.data && <AnnexPreview annex={annex.data} />}
      </div>
      <ConfirmDialog open={ask} title="El archivo tiene errores" confirmLabel="Generar de todos modos" onClose={() => setAsk(false)} onConfirm={() => void generate()}
        message={`Hacienda puede rechazar el archivo de ${periodLabel(period)}: quedan errores por corregir (${blocking}). Lo mejor es corregirlos primero.`} />
    </div>
  )
}
