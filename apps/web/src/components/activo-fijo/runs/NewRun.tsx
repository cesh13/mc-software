'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addMonths, lastDayOfPeriod, periodLabel, type FaPreview, type FaRun } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { useWorkPeriod } from '@/lib/work-period'
import { DateInput, PeriodInput } from '@/components/ui/date-input'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field } from '@/components/ui/form'
import { ActionToolbar } from '@/components/ui/toolbar'
import { formatMoney } from '@/lib/format'
import { FA_API, useFaMutation } from '../use-fixed-assets'
import { PreviewTable } from './PreviewTable'

const SHOWN_PROBLEMS = 10

export function NewRun({ lastPeriod, onClose, onSaved }: { lastPeriod: string | undefined; onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const [workPeriod] = useWorkPeriod()
  // The month after the last one; the working month the first time.
  const [period, setPeriod] = useState(lastPeriod ? addMonths(lastPeriod, 1) : workPeriod)
  const [date, setDate] = useState(lastDayOfPeriod(period))
  const [catchUp, setCatchUp] = useState<string[]>([])
  const [allowGap, setAllowGap] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const body = { period, date, catchUp }
  const preview = useQuery<FaPreview>({
    // Outside the 'fa' prefix: once generated, the month has no preview to refresh.
    queryKey: ['fa-preview', empresa.id, body],
    queryFn: () => apiFetch(`${FA_API}/runs/preview`, { json: body }),
    enabled: !!date,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    // Ticking a row keeps the table in place while the amounts are computed again.
    placeholderData: (prev) => (prev?.period === period ? prev : undefined),
  })
  const run = useFaMutation((expectedTotal: string) => apiFetch<FaRun>(`${FA_API}/runs`, { json: { ...body, allowGap, expectedTotal } }))
  const p = preview.error != null || !date ? undefined : preview.data
  const ready = !!p && !preview.isFetching && !p.problems.length && (!p.gap.length || allowGap) && !run.isPending

  function changePeriod(next: string) {
    setPeriod(next)
    setDate(lastDayOfPeriod(next))
    setCatchUp([])
    setAllowGap(false)
    run.reset()
  }

  async function submit() {
    setConfirming(false)
    if (!p) return
    try {
      onSaved((await run.mutateAsync(p.total)).id)
    } catch {
      // Shown below; the preview is computed again in case the assets changed.
      void preview.refetch()
    }
  }

  return (
    <div>
      <PageHeader title="Generar depreciación" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar shortcuts={!confirming} actions={{ grabar: ready ? () => setConfirming(true) : undefined, cancelar: onClose }} />
        <Field label="Mes a depreciar"><PeriodInput value={period} onChange={changePeriod} /></Field>
        <Field label="Fecha de la partida"><DateInput value={date} min={`${period}-01`} max={lastDayOfPeriod(period)} onChange={setDate} /></Field>
      </div>
      {preview.isLoading && <Loading />}
      <div className="flex flex-col gap-3">
        {(run.error ?? preview.error) != null && <Alert>{errorMessage(run.error ?? preview.error)}</Alert>}
        {p && p.gap.length > 0 && (
          <Alert kind="warning">
            <p className="mb-1">
              {p.gap.length === 1 ? `Falta generar ${periodLabel(p.gap[0]!)}.` : `Faltan ${p.gap.length} meses por generar, desde ${periodLabel(p.gap[0]!)}.`}{' '}
              Lo recomendable es generarlos antes, en orden.
            </p>
            <Checkbox label="Saltar esos meses y seguir" checked={allowGap} onChange={(e) => setAllowGap(e.target.checked)} />
          </Alert>
        )}
        {p && p.problems.length > 0 && (
          <Alert>
            <p className="font-medium">No se puede generar todavía:</p>
            <ul className="ml-4 list-disc">
              {p.problems.slice(0, SHOWN_PROBLEMS).map((x, i) => <li key={i}>{x.message}</li>)}
              {p.problems.length > SHOWN_PROBLEMS && <li>y {p.problems.length - SHOWN_PROBLEMS} más.</li>}
            </ul>
          </Alert>
        )}
        {p && !p.posts && <Alert kind="info">La empresa no contabiliza la depreciación: se guardan las cuotas, sin partida.</Alert>}
        {p && p.lines.length > 0 && (
          <PreviewTable
            preview={p} catchUp={catchUp}
            onCatchUp={(ids) => {
              setCatchUp(ids)
              run.reset()
            }}
          />
        )}
      </div>
      {p && (
        <ConfirmDialog
          open={confirming} title="Generar depreciación" confirmLabel="Generar"
          message={`Se generará la depreciación de ${periodLabel(period)} de ${p.lines.length} activos por ${formatMoney(p.total)}${p.posts ? ', con su partida contable' : ''}. ¿Desea continuar?`}
          onConfirm={() => void submit()} onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
