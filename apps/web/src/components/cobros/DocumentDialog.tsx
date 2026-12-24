'use client'

import { useState } from 'react'
import { AR_KIND_LABELS, isZeroMoney, type ArApplication, type ArDocument } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Item, ReasonDialog } from '@/components/ui/reason-dialog'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ApplyDialog } from './ApplyDialog'
import { AR, isCredit } from './use-cobros'

// One document: what paid it, and what can be done with it.
export function DocumentDialog({ doc: d, onClose }: { doc: ArDocument; onClose: () => void }) {
  const { can } = usePermissions()
  const credit = isCredit(d.kind)
  const live = d.status === 'vigente'
  const [step, setStep] = useState<'void' | 'apply' | null>(null)
  const payments = useApi<ArApplication[]>(`${AR}/documents/${d.id}/applications`, {}, { enabled: !credit })
  const release = useApiMutation((id: string) => apiFetch(`${AR}/documents/applications/${id}/release`, { method: 'POST' }))
  const annul = useApiMutation((reason: string) => apiFetch(`${AR}/documents/${d.id}/void`, { json: { reason } }))
  const title = `${AR_KIND_LABELS[d.kind]} ${d.number}`

  if (step === 'void') {
    return <ReasonDialog title={`Anular ${title.toLowerCase()}`} note="Se anula también su partida. No se borra." onClose={onClose} onConfirm={(reason) => annul.mutateAsync(reason)} />
  }
  if (step === 'apply') {
    return <ApplyDialog onClose={onClose} credit={{ type: 'document', id: d.id, number: title, partyId: d.partyId, partyName: d.partyName, available: d.balance }} />
  }
  return (
    <Dialog open wide title={title} onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cerrar (Esc)</Button>
        {live && d.source === 'manual' && can('ar.document.void') && <Button variant="danger" onClick={() => setStep('void')}>Anular</Button>}
        {live && credit && !isZeroMoney(d.balance) && can('ar.receipt.create') && <Button variant="primary" onClick={() => setStep('apply')}>Aplicar a documentos</Button>}
      </>
    }>
      <div className="flex flex-col gap-3">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <Item label="Cliente">{d.partyName}</Item><Item label="Fecha">{formatDate(d.date)}</Item>
          {!credit && <Item label="Vence">{formatDate(d.dueDate ?? d.date)}</Item>}
          <Item label="Monto">{formatMoney(d.total)}</Item><Item label={credit ? 'Sin aplicar' : 'Saldo'}><b>{formatMoney(d.balance)}</b></Item>
          {d.concept && <Item label="Concepto">{d.concept}</Item>}
        </dl>
        {d.source === 'ventas' && <p className="text-xs text-gray-600">Viene de Facturación: se anula allí.</p>}
        {payments.isLoading && !credit && <Loading />}
        {payments.data && payments.data.length > 0 && (
          <Table aria-label="Pagos aplicados">
            <thead><tr><Th className="w-28">Aplicado el</Th><Th>Con</Th><Th className="w-28 text-right">Monto</Th><Th className="w-24" /></tr></thead>
            <tbody>{payments.data.map((a) => (
              <tr key={a.id}>
                <Td>{formatDate(a.date)}</Td><Td>{a.from === 'recibo' ? 'Recibo' : 'Abono o nota'} {a.number}</Td><MoneyTd value={a.amount} />
                <Td className="text-right">{can('ar.receipt.void') && <Button size="sm" title="El monto queda a favor del cliente" disabled={release.isPending} onClick={() => release.mutate(a.id, { onSuccess: onClose })}>Quitar</Button>}</Td>
              </tr>))}</tbody>
          </Table>
        )}
        {payments.data?.length === 0 && <p className="text-sm text-gray-600">No tiene pagos aplicados.</p>}
        {(release.error ?? payments.error) != null && <Alert>{errorMessage(release.error ?? payments.error)}</Alert>}
      </div>
    </Dialog>
  )
}
