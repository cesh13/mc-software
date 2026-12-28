'use client'

import { useState } from 'react'
import type { Deposit } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { useWorkPeriod } from '@/lib/work-period'
import { lastDay } from '@/components/inventario/DocumentsScreen'
import { Button, cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { ReasonDialog } from '@/components/ui/reason-dialog'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { DepositEditor } from './DepositEditor'
import { AR } from './use-cobros'

// Remesas: el efectivo y los cheques de los recibos que se llevan al banco.
export function DepositsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [adding, setAdding] = useState(false)
  const [voiding, setVoiding] = useState<Deposit | null>(null)
  const list = useApi<Deposit[]>(`${AR}/deposits`, { from: `${period}-01`, to: lastDay(period) })
  const annul = useApiMutation((v: { id: string; reason: string }) => apiFetch(`${AR}/deposits/${v.id}/void`, { json: { reason: v.reason } }))
  if (adding) return <DepositEditor onClose={() => setAdding(false)} />
  return (
    <div>
      <PageHeader title="Remesas al banco" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar shortcuts={!voiding} actions={{ agregar: can('ar.deposit.create') ? () => setAdding(true) : undefined }} />
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data?.length === 0 && <p className="py-6 text-sm text-gray-500">No hay remesas en el mes.</p>}
      {!!list.data?.length && (
        <Table aria-label="Remesas">
          <thead><tr><Th className="w-24">Fecha</Th><Th className="w-24">Remesa</Th><Th>Referencia</Th><Th className="w-24 text-right">Recibos</Th><Th className="w-28 text-right">Efectivo</Th><Th className="w-28 text-right">Cheques</Th><Th className="w-28 text-right">Total</Th><Th className="w-28" /></tr></thead>
          <tbody>
            {list.data.map((d) => (
              <tr key={d.id} className={cx(d.status === 'anulado' && 'text-gray-400 line-through')}>
                <Td>{formatDate(d.date)}</Td><Td className="font-mono text-xs">{d.number}</Td><Td>{d.reference}</Td><Td className="text-right tabular-nums">{d.receipts}</Td>
                <MoneyTd value={d.cash} /><MoneyTd value={d.checks} /><MoneyTd value={d.total} bold />
                <Td className="text-right">{d.status === 'vigente' && can('ar.deposit.void') && <Button size="sm" onClick={() => setVoiding(d)}>Anular</Button>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {voiding && <ReasonDialog title={`Anular remesa ${voiding.number}`} note="Los recibos vuelven a quedar en caja para otra remesa." onClose={() => setVoiding(null)} onConfirm={(reason) => annul.mutateAsync({ id: voiding.id, reason })} />}
    </div>
  )
}
