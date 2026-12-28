'use client'

import { useState } from 'react'
import { isZeroMoney, RECEIPT_FORM_LABELS, type Receipt } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { useApi, useApiMutation } from '@/lib/use-api'
import { todayIso } from '@/components/inventario/format'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { Item, ReasonDialog } from '@/components/ui/reason-dialog'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { ApplyDialog } from './ApplyDialog'
import { ReceiptPrint } from './ReceiptPrint'
import { receiptState } from './ReceiptsScreen'
import { AR } from './use-cobros'

export function ReceiptView({ id, onClose, previous, next }: { id: string; onClose: () => void; previous?: () => void; next?: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const receipt = useApi<Receipt>(`${AR}/receipts/${id}`)
  const [dialog, setDialog] = useState<'void' | 'reject' | 'apply' | null>(null)
  const [date, setDate] = useState(todayIso())
  const act = useApiMutation((v: { what: 'void' | 'reject'; reason: string; date?: string }) => apiFetch(`${AR}/receipts/${id}/${v.what}`, { json: { reason: v.reason, date: v.date } }))
  const r = receipt.data
  const live = r?.status === 'vigente' && r.checkStatus !== 'rechazado'
  const close = () => setDialog(null)
  return (
    <div>
      <div className="print:hidden">
        <PageHeader title={`Recibo ${r?.number ?? ''}`} subtitle={r && !live ? receiptState(r).toUpperCase() : empresa.name} />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ActionToolbar shortcuts={!dialog} actions={{
            anterior: previous, siguiente: next, anular: live && can('ar.receipt.void') ? () => setDialog('void') : undefined, imprimir: r ? openPrintPreview : undefined, cancelar: onClose,
          }} />
          {r && live && !isZeroMoney(r.unapplied) && can('ar.receipt.create') && <Button onClick={() => setDialog('apply')}>Aplicar saldo a favor</Button>}
          {r && live && r.form === 'CH' && can('ar.receipt.void') && <Button onClick={() => setDialog('reject')}>Cheque rechazado</Button>}
        </div>
        {receipt.isLoading && <Loading />}
        {receipt.error != null && <Alert>{errorMessage(receipt.error)}</Alert>}
        {r && (
          <>
            <dl className="mb-4 grid max-w-4xl grid-cols-2 gap-x-6 gap-y-2 text-sm lg:grid-cols-4">
              <Item label="Cliente">{r.partyName}</Item><Item label="Fecha">{formatDate(r.date)}</Item>
              <Item label="Forma de pago">{RECEIPT_FORM_LABELS[r.form]}</Item><Item label="Estado">{receiptState(r)}</Item>
              <Item label="Monto"><b>{formatMoney(r.amount)}</b></Item><Item label="Sin aplicar">{formatMoney(r.unapplied)}</Item>
              {r.form === 'CH' && <Item label="Cheque">{r.checkNumber} {r.bank}{r.checkDate && `, se cobra desde el ${formatDate(r.checkDate)}`}</Item>}
              {r.reference && <Item label="Referencia">{r.reference}</Item>}{r.notes && <Item label="Observaciones">{r.notes}</Item>}
            </dl>
            {r.applications.length > 0 && (
              <Table aria-label="Documentos pagados" className="max-w-xl">
                <thead><tr><Th>Documento pagado</Th><Th className="w-32 text-right">Monto</Th></tr></thead>
                <tbody>{r.applications.map((a) => <tr key={a.documentId}><Td className="font-mono text-xs">{a.number}</Td><MoneyTd value={a.amount} /></tr>)}</tbody>
              </Table>
            )}
          </>
        )}
      </div>
      {r && <ReceiptPrint receipt={r} />}
      {r && dialog === 'apply' && <ApplyDialog onClose={close} credit={{ type: 'receipt', id, number: `El recibo ${r.number}`, partyId: r.partyId, partyName: r.partyName, available: r.unapplied }} />}
      {r && dialog === 'void' && (
        <ReasonDialog title={`Anular recibo ${r.number}`} onClose={close} onConfirm={(reason) => act.mutateAsync({ what: 'void', reason })}
          note="Los documentos que pagaba vuelven a quedar pendientes y su partida se anula." />
      )}
      {r && dialog === 'reject' && (
        <ReasonDialog title={`Cheque ${r.checkNumber} rechazado`} confirmLabel="Registrar rechazo" onClose={close} onConfirm={(reason) => act.mutateAsync({ what: 'reject', reason, date })}
          note="El cliente vuelve a deber los documentos que pagó con este cheque. El recibo no se borra.">
          <Field label="Fecha del rechazo"><DateInput value={date} onChange={setDate} /></Field>
        </ReasonDialog>
      )}
    </div>
  )
}
