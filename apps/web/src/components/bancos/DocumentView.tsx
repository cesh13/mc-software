'use client'

import { useState } from 'react'
import type { BankDocument } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { Detail, Details, EntryTable, SectionTitle } from '@/components/modulo/detail'
import { BANK_API, useModuleMutation, useModuleQuery } from '@/components/modulo/use-module'
import { VoidDialog } from '@/components/modulo/VoidDialog'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { statusOf } from './DocumentsScreen'

export function DocumentView(p: { id: string; onClose: () => void; onEdit: (doc: BankDocument) => void; onNew: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const url = `${BANK_API}/documents/${p.id}`
  const doc = useModuleQuery<BankDocument>(url)
  const [dialog, setDialog] = useState<'void' | 'number' | null>(null)
  const d = doc.data
  const alive = d?.status === 'issued' && !d.reconciled
  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">{empresa.name}</h1>
      <PageHeader title={d ? `${d.typeName} ${d.number}` : 'Documento bancario'} subtitle={d?.status === 'voided' ? 'ANULADO' : empresa.name}
        actions={d && d.editable && can('bnk.document.renumber') && <Button onClick={() => setDialog('number')}>Cambiar número</Button>} />
      <div className="mb-3">
        <ActionToolbar shortcuts={!dialog} actions={{
          agregar: can('bnk.document.create') ? p.onNew : undefined,
          anular: d && alive && can('bnk.document.void') ? () => setDialog('void') : undefined,
          modificar: d?.editable && can('bnk.document.edit') ? () => p.onEdit(d) : undefined,
          cancelar: p.onClose, imprimir: openPrintPreview,
        }} />
      </div>
      {doc.isLoading && <Loading />}
      {doc.error != null && <Alert>{errorMessage(doc.error)}</Alert>}
      {d && (
        <>
          <Details>
            <Detail label="Cuenta bancaria" value={`${d.accountNumber} - ${d.accountName}`} />
            <Detail label="Fecha" value={formatDate(d.date)} />
            <Detail label="Monto" value={<strong className="tabular-nums">{formatMoney(d.amount)}</strong>} />
            <Detail label="Estado" value={statusOf(d)} />
            <Detail label="A nombre de" value={d.payeeName} />
            <Detail label="Proveedor o cliente" value={d.partyName} />
            <Detail label="Cuenta de destino" value={d.destAccountNumber} />
            <Detail label="Concepto" value={d.concept} />
            <Detail label="Impuesto a operaciones financieras" value={d.liofAmount === '0.00' ? '' : formatMoney(d.liofAmount)} />
            <Detail label="Se cobra desde" value={formatDate(d.postDatedFor)} />
            <Detail label="Partida" value={d.entry ? `${d.entry.number} (${d.entry.period})` : 'Sin partida'} />
            <Detail label="Motivo de anulación" value={d.voidReason} />
          </Details>
          {d.isLinked && <Alert kind="info">Este documento describe una partida que ya estaba en contabilidad. Anularlo no toca la partida.</Alert>}
          {d.payments.length > 0 && (
            <>
              <SectionTitle>Comprobantes que paga</SectionTitle>
              <Table aria-label="Comprobantes pagados" className="max-w-xl">
                <thead><tr><Th className="w-24">Tipo</Th><Th>Número</Th><Th className="w-32 text-right">Abono</Th></tr></thead>
                <tbody>{d.payments.map((x) => <tr key={x.documentId}><Td>{x.typeCode}</Td><Td>{x.number}</Td><MoneyTd value={x.amount} /></tr>)}</tbody>
              </Table>
            </>
          )}
          <SectionTitle>Partida contable</SectionTitle>
          <EntryTable lines={d.lines} />
        </>
      )}
      {dialog === 'void' && d && (
        <VoidDialog url={`${url}/void`} label={`${d.typeCode} ${d.number}`} onClose={() => setDialog(null)}
          explain="Se deja sin efecto la partida y los comprobantes pagados recuperan su saldo. El número de un cheque anulado no se vuelve a usar." />
      )}
      {dialog === 'number' && d && <NumberDialog url={`${url}/number`} current={d.number} onClose={() => setDialog(null)} />}
    </div>
  )
}

function NumberDialog({ url, current, onClose }: { url: string; current: string; onClose: () => void }) {
  const [number, setNumber] = useState(current)
  const save = useModuleMutation(() => apiFetch(url, { json: { number } }))
  const submit = () => save.mutateAsync(undefined).then(onClose, () => undefined)
  return (
    <Dialog open title="Cambiar número" onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancelar (Esc)</Button>
        <Button variant="primary" disabled={save.isPending || !number.trim() || number === current} onClick={() => void submit()}>Cambiar</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Field label="Número correcto" hint="También cambia en la partida y en el estado de cuenta del proveedor."><Input autoFocus value={number} maxLength={20} onChange={(e) => setNumber(e.target.value)} /></Field>
        {save.error != null && <Alert>{errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  )
}
