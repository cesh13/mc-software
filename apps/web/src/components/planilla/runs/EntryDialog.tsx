'use client'

import type { PayrollEntryPreview } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { PAY_API, usePay, usePayMutation } from '../use-payroll'

// Shows the entry before creating it.
export function EntryDialog({ runId, onClose }: { runId: string; onClose: () => void }) {
  const preview = usePay<PayrollEntryPreview>(`/runs/${runId}/entry`)
  const post = usePayMutation(() => apiFetch(`${PAY_API}/runs/${runId}/post`, { method: 'POST' }))
  const d = preview.data
  const error = preview.error ?? post.error
  return (
    <Dialog
      open wide title="Generar partida" onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar (Esc)</Button>
          <Button variant="primary" disabled={!d || post.isPending} onClick={() => post.mutate(undefined, { onSuccess: onClose })}>Generar partida</Button>
        </>
      }
    >
      {preview.isLoading && <Loading />}
      {error != null && <div className="mb-3"><Alert>{errorMessage(error)}</Alert></div>}
      {d && (
        <>
          <p className="mb-2 text-sm text-gray-700">{formatDate(d.date)} · {d.concept}</p>
          <Table aria-label="Partida">
            <thead><tr><Th className="w-28">Cuenta</Th><Th>Nombre</Th><Th className="w-20">Centro</Th><Th className="w-28 text-right">Cargo</Th><Th className="w-28 text-right">Abono</Th></tr></thead>
            <tbody>
              {d.lines.map((l, i) => (
                <tr key={i}><Td className="font-mono text-xs">{l.accountCode}</Td><Td>{l.accountName}</Td><Td>{l.costCenterCode ?? ''}</Td><MoneyTd value={l.debit} /><MoneyTd value={l.credit} /></tr>
              ))}
              <tr className="bg-gray-50"><Td colSpan={3} className="font-semibold">Total</Td><MoneyTd value={d.totals.debit} bold /><MoneyTd value={d.totals.credit} bold /></tr>
            </tbody>
          </Table>
        </>
      )}
    </Dialog>
  )
}
