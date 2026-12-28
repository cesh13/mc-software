'use client'

import Link from 'next/link'
import type { MigrationRun } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { Alert, Loading } from '@/components/ui/feedback'
import { Table, Td, Th } from '@/components/ui/table'
import { countLabel } from './count-labels'
import { FindingsList } from './FindingsList'
import { InspectionView } from './InspectionView'
import { ApplyPanel } from './ApplyPanel'
import { useImporters, useRun } from './use-migration'

const STATUS: Record<MigrationRun['status'], string> = { running: 'En curso…', ok: 'Terminada', failed: 'Con errores' }

// Detail of one trial import: counts and findings per importer.
export function RunView({ id }: { id: string }) {
  const run = useRun(id)
  const importers = useImporters()
  if (run.isLoading) return <Loading />
  if (run.error) return <Alert>{errorMessage(run.error)}</Alert>
  const r = run.data!
  const applying = r.mode === 'aplicar'
  return (
    <div className="flex flex-col gap-4">
      <div className="text-sm text-gray-700">
        <span className="font-semibold">{STATUS[r.status]}</span>
        {' · '}{r.startedByName ?? r.startedBy} · {formatDateTime(r.startedAt)}
        {' · '}Carpeta: <span className="font-mono">{r.root}</span>
        {r.options.replace ? ' · reemplazando la importación anterior' : ''}
      </div>
      {r.status === 'running' && <Loading label={applying ? 'Haciendo el respaldo e importando a los datos reales…' : 'Importando en la copia…'} />}
      {applying && r.status === 'ok' && (
        <Alert kind="success">
          La importación quedó en los datos reales. Si algo no está bien, puede volver al respaldo {r.backupId} en{' '}
          <Link className="font-medium underline" href="/respaldos">Respaldos</Link>.
        </Alert>
      )}
      {r.error && <Alert>{r.error}</Alert>}
      {r.results.map((res) => (
        <section key={res.importer} className="rounded-md border border-gray-200 bg-gray-50 p-3">
          <h3 className="mb-2 font-semibold text-gray-900">
            {importers.data?.find((i) => i.id === res.importer)?.label ?? res.importer}
            <span className="ml-2 text-xs font-normal text-gray-500">{(res.durationMs / 1000).toFixed(1)} s</span>
          </h3>
          {res.error && <Alert>{res.error}</Alert>}
          {Object.keys(res.counts).length > 0 && (
            <div className="mb-3 max-w-xl">
              <Table>
                <thead><tr><Th>Concepto</Th><Th className="text-right">Cantidad</Th></tr></thead>
                <tbody>
                  {Object.entries(res.counts).map(([k, v]) => (
                    <tr key={k}><Td>{countLabel(k)}</Td><Td className="text-right tabular-nums">{v.toLocaleString('es-SV')}</Td></tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
          <FindingsList findings={res.findings} />
        </section>
      ))}
      <ApplyPanel trial={r} />
      {r.inspection && (
        <details className="rounded-md border border-gray-200 p-3" open={r.inspection.findings.some((f) => f.severity !== 'info')}>
          <summary className="cursor-pointer text-sm font-medium">Revisión de la carpeta en esta prueba</summary>
          <div className="mt-3"><InspectionView result={r.inspection} /></div>
        </details>
      )}
    </div>
  )
}
