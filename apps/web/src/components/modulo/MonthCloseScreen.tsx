'use client'

import { useState } from 'react'
import { REOPEN_REASON_MIN, periodLabel, type PeriodStatus } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { useModuleMutation, useModuleQuery } from './use-module'

type Row = { period: string; status: PeriodStatus; closedAt: string | null }

// Month close of a module served by `periodsRouter`. Reopening asks for a reason.
export function MonthCloseScreen(p: { title: string; url: string; permission: string; blocks: string }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(String(thisYear))
  const [ask, setAsk] = useState<Row | null>(null)
  const [reason, setReason] = useState('')
  const list = useModuleQuery<Row[]>(p.url, { year })
  const act = useModuleMutation((r: Row) =>
    apiFetch(`${p.url}/${r.period}/${r.status === 'open' ? 'close' : 'reopen'}`, { json: { reason } }))
  const closing = ask?.status === 'open'
  const ready = closing || reason.trim().length >= REOPEN_REASON_MIN

  async function confirm() {
    if (!ask || act.isPending || !ready) return
    try {
      await act.mutateAsync(ask)
      setAsk(null)
    } catch {
      // Shown in the dialog.
    }
  }
  return (
    <div>
      <PageHeader title={p.title} subtitle={empresa.name} />
      <Field label="Año" className="mb-3 w-32">
        <Select value={year} onChange={(e) => setYear(e.target.value)}>
          {Array.from({ length: 8 }, (_, k) => String(thisYear - k)).map((y) => <option key={y}>{y}</option>)}
        </Select>
      </Field>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && (
        <Table aria-label="Meses" className="max-w-2xl">
          <thead><tr><Th>Mes</Th><Th className="w-28">Estado</Th><Th className="w-28">Cerrado el</Th><Th className="w-28" /></tr></thead>
          <tbody>
            {list.data.map((r) => (
              <tr key={r.period}>
                <Td>{periodLabel(r.period)}</Td>
                <Td>{r.status === 'open' ? 'Abierto' : 'Cerrado'}</Td>
                <Td>{formatDate(r.closedAt)}</Td>
                <Td className="text-right">
                  {r.status !== 'filed' && can(`${p.permission}.${r.status === 'open' ? 'close' : 'reopen'}`) && (
                    <Button size="sm" onClick={() => { act.reset(); setReason(''); setAsk(r) }}>{r.status === 'open' ? 'Cerrar' : 'Reabrir'}</Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {ask && (
        <Dialog open title={`${closing ? 'Cerrar' : 'Reabrir'} ${periodLabel(ask.period)}`} onClose={() => setAsk(null)} footer={
          <>
            <Button onClick={() => setAsk(null)}>Cancelar</Button>
            <Button variant="primary" disabled={!ready || act.isPending} onClick={() => void confirm()}>{closing ? 'Cerrar mes' : 'Reabrir mes'}</Button>
          </>
        }>
          <div className="flex flex-col gap-3 text-sm text-gray-700">
            <p>{closing ? `En un mes cerrado no se pueden ${p.blocks}.` : `Se podrán ${p.blocks} otra vez.`}</p>
            {!closing && (
              <Field label="Motivo para reabrir" hint={`Queda en la bitácora. Al menos ${REOPEN_REASON_MIN} caracteres.`}>
                <Input autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
              </Field>
            )}
            {act.error != null && <Alert>{errorMessage(act.error)}</Alert>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
