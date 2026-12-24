'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { REOPEN_REASON_MIN, periodLabel } from '@accounting/shared'
import { apiFetch, errorMessage, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { INV_API, invKey, useInvMutation } from './use-inventory'

type Row = { period: string; status: 'open' | 'closed' | 'filed'; closedAt: string | null }

// Cierre de mes de inventario (área 'inventory' de core_periods). Un mes cerrado
// no admite movimientos; reabrirlo pide motivo y queda en la bitácora.
export function PeriodsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [reason, setReason] = useState('')
  const [ask, setAsk] = useState<{ period: string; close: boolean } | null>(null)
  const list = useQuery<Row[]>({ queryKey: invKey(empresa.id, 'periods', year), queryFn: () => apiFetch(`${INV_API}/periods${qs({ year })}`) })
  const act = useInvMutation((v: { period: string; close: boolean }) =>
    apiFetch(`${INV_API}/periods/${v.period}/${v.close ? 'close' : 'reopen'}`, { json: v.close ? {} : { reason } }))
  const open = (period: string, close: boolean) => {
    act.reset()
    setReason('')
    setAsk({ period, close })
  }
  async function confirm() {
    if (!ask || act.isPending || (!ask.close && reason.trim().length < REOPEN_REASON_MIN)) return
    try {
      await act.mutateAsync(ask)
      setAsk(null)
    } catch {
      // Shown in the dialog.
    }
  }
  const years = Array.from({ length: 8 }, (_, k) => String(new Date().getFullYear() - k))
  return (
    <div>
      <PageHeader title="Cierre de mes de inventario" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Año">
          <Select value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</Select>
        </Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <div className="mb-3"><Alert>{errorMessage(list.error)}</Alert></div>}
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
                  {r.status === 'open' && can('inv.period.close') && (
                    <Button size="sm" disabled={act.isPending} onClick={() => open(r.period, true)}>Cerrar</Button>
                  )}
                  {r.status === 'closed' && can('inv.period.reopen') && (
                    <Button size="sm" disabled={act.isPending} onClick={() => open(r.period, false)}>Reabrir</Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={ask !== null}
        title={ask?.close ? 'Cerrar mes de inventario' : 'Reabrir mes de inventario'}
        confirmLabel={ask?.close ? 'Cerrar mes' : 'Reabrir mes'}
        message={
          <>
            {ask?.close
              ? `¿Desea cerrar ${periodLabel(ask.period)}? En un mes cerrado no se pueden grabar movimientos.`
              : `¿Desea reabrir ${ask ? periodLabel(ask.period) : ''}? Se podrán grabar movimientos de ese mes otra vez.`}
            {ask && !ask.close && (
              <label className="mt-3 block text-sm">
                Motivo (obligatorio, queda en la bitácora)
                <Input className="mt-1 w-full" value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
                {reason.trim().length < REOPEN_REASON_MIN && (
                  <span className="mt-1 block text-xs text-gray-500">Al menos {REOPEN_REASON_MIN} caracteres.</span>
                )}
              </label>
            )}
            {act.error != null && <span className="mt-2 block text-red-700">{errorMessage(act.error)}</span>}
          </>
        }
        onConfirm={() => void confirm()}
        onClose={() => setAsk(null)}
      />
    </div>
  )
}
