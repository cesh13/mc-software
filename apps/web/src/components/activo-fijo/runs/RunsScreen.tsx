'use client'

import { useState } from 'react'
import { periodLabel } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useRuns } from '../use-fixed-assets'
import { NewRun } from './NewRun'
import { RunView } from './RunView'

type Mode = { kind: 'list' } | { kind: 'new' } | { kind: 'view'; id: string }

// Legacy "Generar depreciación", with the history of the months already generated.
export function RunsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const runs = useRuns()
  const toList = () => setMode({ kind: 'list' })
  const last = runs.data?.find((r) => r.status === 'vigente')?.period

  if (mode.kind === 'new') return <NewRun lastPeriod={last} onClose={toList} onSaved={(id) => setMode({ kind: 'view', id })} />
  if (mode.kind === 'view') return <RunView id={mode.id} onClose={toList} />
  return (
    <div>
      <PageHeader title="Depreciación mensual" subtitle={empresa.name} />
      <div className="mb-3">
        <ActionToolbar actions={{ agregar: runs.data && can('fa.run.create') ? () => setMode({ kind: 'new' }) : undefined }} />
      </div>
      {runs.isLoading && <Loading />}
      {runs.error != null && <Alert>{errorMessage(runs.error)}</Alert>}
      {runs.data?.length === 0 && (
        <p className="py-6 text-sm text-gray-500">Todavía no se ha generado ninguna depreciación. {can('fa.run.create') && 'Use Agregar para generar la del mes.'}</p>
      )}
      {!!runs.data?.length && (
        <Table aria-label="Depreciaciones generadas">
          <thead>
            <tr>
              <Th>Mes</Th><Th className="w-28">Fecha</Th><Th className="w-32">Partida</Th><Th className="w-20 text-right">Activos</Th>
              <Th className="w-32 text-right">Total</Th><Th className="w-48">Estado</Th>
            </tr>
          </thead>
          <tbody>
            {runs.data.map((r) => (
              <tr
                key={r.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer focus:bg-blue-100/70 focus:outline-none', r.status === 'anulada' && 'text-gray-400')}
                onClick={() => setMode({ kind: 'view', id: r.id })}
                onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: r.id })}
              >
                <Td>{periodLabel(r.period)}</Td><Td>{formatDate(r.date)}</Td><Td className="font-mono text-xs">{r.entryLabel ?? ''}</Td>
                <Td className="text-right tabular-nums">{r.lineCount}</Td><MoneyTd value={r.total} showZero />
                <Td>{r.status === 'anulada' ? 'Anulada' : r.imported ? 'Del sistema anterior' : 'Vigente'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  )
}
