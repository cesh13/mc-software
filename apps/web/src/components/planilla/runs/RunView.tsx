'use client'

import { useState } from 'react'
import { SEVERANCE_LABELS, type RunLine } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { openPrintPreview } from '@/lib/print'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { ExportButtons } from '@/components/ui/export-buttons'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useRun, useSeesSalaries } from '../use-payroll'
import { LandscapePage } from '../LandscapePage'
import { LineDialog } from './LineDialog'
import { LinesTable } from './LinesTable'
import { Novelties } from './Novelties'
import { Payslips } from './Payslips'
import { RunSteps } from './RunSteps'
import { StatusBadge } from './RunsScreen'
import { runDoc } from './export-docs'

type Print = 'planilla' | 'boletas'

// One payroll from start to end: type changes, calculate, review, close, entry.
export function RunView({ id, onClose }: { id: string; onClose: () => void }) {
  const { empresa } = useEmpresa()
  const sees = useSeesSalaries()
  const query = useRun(id)
  const [line, setLine] = useState<RunLine | null>(null)
  const [busy, setBusy] = useState(false)
  const [print, setPrint] = useState<Print>('planilla')
  const run = query.data
  if (!run) {
    return (
      <div>
        {query.isLoading && <Loading />}
        {query.error != null && <div className="flex flex-col items-start gap-3"><Alert>{errorMessage(query.error)}</Alert><Button onClick={onClose}>Volver</Button></div>}
      </div>
    )
  }
  const preview = (what: Print) => { setPrint(what); openPrintPreview() }
  const canPrint = sees && run.lines.length > 0
  const warned = run.lines.filter((l) => l.warnings.length)
  return (
    <div>
      <div className="hidden print:block">
        {print === 'boletas' ? <Payslips run={run} empresaName={empresa.name} /> : (
          <>
            <LandscapePage />
            <h1 className="text-lg font-semibold">{empresa.name}</h1>
            <p className="mb-3 text-sm">{run.label} · Fecha de pago {formatDate(run.payDate)}{run.status !== 'cerrada' && ' · BORRADOR'}</p>
          </>
        )}
      </div>
      <div className="print:hidden">
        <PageHeader title={run.label} subtitle={`${empresa.name} · pago ${formatDate(run.payDate)}`} actions={<StatusBadge status={run.status} />} />
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <ActionToolbar shortcuts={!line && !busy} actions={{ imprimir: canPrint ? () => preview('planilla') : undefined, cancelar: onClose }} />
          {sees && <Button disabled={!canPrint} onClick={() => preview('boletas')}>Boletas de pago</Button>}
          {sees && <ExportButtons doc={canPrint ? () => runDoc(run) : null} />}
        </div>
        <RunSteps run={run} onBusy={setBusy} />
        {run.voidReason && <div className="mb-3"><Alert kind="info">Anulada: {run.voidReason}</Alert></div>}
        {run.hasUnconfirmedParams && run.status !== 'anulada' && (
          <div className="mb-3"><Alert kind="warning">Se calculó con parámetros de ley que nadie ha confirmado. Revíselos en Parámetros de ley.</Alert></div>
        )}
        {warned.length > 0 && (
          <div className="mb-3">
            <Alert kind="warning">
              <ul className="list-inside list-disc">{warned.flatMap((l) => l.warnings.map((w) => <li key={l.id + w}>{l.employeeCode} {l.employeeName}: {w}</li>))}</ul>
            </Alert>
          </div>
        )}
        {run.severance && (
          <p className="mb-3 text-sm text-gray-700">
            {SEVERANCE_LABELS[run.severance.reason]} · último día {formatDate(run.severance.date)}
          </p>
        )}
        {sees && run.lines.length > 0 && (
          <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([['Total ingresos', run.gross], ['Total descuentos', run.deductions], ['Líquido a pagar', run.net], ['Aporte patronal', run.employerCost]] as const).map(([label, value]) => (
              <div key={label} className="rounded-md border border-gray-200 bg-white px-3 py-2">
                <dt className="text-xs text-gray-500">{label}</dt><dd className="text-lg font-semibold tabular-nums">{formatMoney(value)}</dd>
              </div>
            ))}
          </dl>
        )}
        <Novelties run={run} onOpen={setBusy} />
      </div>
      <div className={print === 'boletas' ? 'print:hidden' : undefined}><LinesTable run={run} onOpen={setLine} /></div>
      {line && <LineDialog line={line} onClose={() => setLine(null)} />}
    </div>
  )
}
