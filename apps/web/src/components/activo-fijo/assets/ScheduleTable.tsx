'use client'

import { periodLabel } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { cx } from '@/components/ui/button'
import { ExportButtons } from '@/components/ui/export-buttons'
import { Alert, Loading } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { scheduleDoc } from '../export-docs'
import { useSchedule } from '../use-fixed-assets'

// Legacy "Ver Depre": posted installments, then the ones still to come in grey.
export function ScheduleTable({ id }: { id: string }) {
  const q = useSchedule(id)
  if (q.isLoading) return <Loading />
  if (q.error != null) return <Alert>{errorMessage(q.error)}</Alert>
  const s = q.data!
  if (!s.rows.length) return <p className="text-sm text-gray-500">No hay cuotas aplicadas ni pendientes.</p>
  return (
    <div className="max-w-3xl">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Depreciación del activo</h2>
        <ExportButtons doc={() => scheduleDoc(s)} />
      </div>
      <Table aria-label="Depreciación del activo">
        <thead>
          <tr>
            <Th className="w-16 text-right">Cuota</Th><Th>Mes</Th><Th className="w-28">Partida</Th>
            <Th className="w-28 text-right">Valor</Th><Th className="w-32 text-right">Acumulada</Th><Th className="w-32 text-right">En libros</Th>
          </tr>
        </thead>
        <tbody>
          {s.rows.map((r) => (
            <tr key={`${r.period}-${r.installmentNo}`} className={cx(!r.posted && 'text-gray-400')}>
              <Td className="text-right tabular-nums">{r.installmentNo}</Td><Td>{periodLabel(r.period)}</Td>
              <Td className="text-xs">{r.posted ? r.entryLabel ?? 'Aplicada' : 'Pendiente'}</Td>
              <MoneyTd value={r.amount} showZero /><MoneyTd value={r.accumulated} showZero /><MoneyTd value={r.bookValue} showZero />
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}
