'use client'

import { useState } from 'react'
import { isZeroMoney, type ApDocument, type ApMovement } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { formatQty, todayIso } from '@/components/inventario/format'
import { useItems } from '@/components/inventario/use-inventory'
import { Detail, Details, EntryTable, SectionTitle } from '@/components/modulo/detail'
import { AP_API, useModuleEnabled, useModuleQuery } from '@/components/modulo/use-module'
import { VoidDialog } from '@/components/modulo/VoidDialog'
import { Attachments } from '@/components/ui/attachments'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { statusOf } from './DocumentsScreen'
import { AP_DOCS } from './use-ap'

export function DocumentView(p: { id: string; onClose: () => void; onEdit: (doc: ApDocument) => void; onNew: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const inventory = useModuleEnabled('inventory')
  const doc = useModuleQuery<ApDocument>(`${AP_DOCS}/${p.id}`)
  const [voiding, setVoiding] = useState<'document' | ApMovement | null>(null)
  const d = doc.data
  const amount = (label: string, v: string) => <Detail label={label} value={isZeroMoney(v) ? '' : <span className="tabular-nums">{formatMoney(v)}</span>} />
  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">{empresa.name}</h1>
      <PageHeader title={d ? `${d.typeName} ${d.number}` : 'Comprobante'} subtitle={d?.status === 'voided' ? 'ANULADO' : empresa.name} />
      <div className="mb-3">
        <ActionToolbar shortcuts={!voiding} actions={{
          agregar: can('ap.document.create') ? p.onNew : undefined,
          anular: d?.status === 'open' && can('ap.document.void') ? () => setVoiding('document') : undefined,
          modificar: d?.editable && can('ap.document.edit') ? () => p.onEdit(d) : undefined,
          cancelar: p.onClose, imprimir: openPrintPreview,
        }} />
      </div>
      {doc.isLoading && <Loading />}
      {doc.error != null && <Alert>{errorMessage(doc.error)}</Alert>}
      {d && (
        <>
          <Details>
            <Detail label="Proveedor" value={`${d.partyCode} - ${d.partyName}`} />
            <Detail label="Fecha del comprobante" value={formatDate(d.issueDate)} />
            <Detail label="Recibido" value={formatDate(d.receivedDate)} />
            <Detail label="Vence" value={d.isNote ? '' : formatDate(d.dueDate)} />
            <Detail label="Se aplica a" value={d.appliesToNumber} />
            {amount('Gravado', d.taxable)}{amount('Exento y no sujeto', d.exempt)}{amount('IVA', d.vat)}{amount('IVA retenido', d.vatWithheld)}
            {amount('IVA percibido', d.vatPerceived)}{amount('Renta retenida', d.incomeTax)}{amount('Otros cargos', d.otherCharge)}
            <Detail label="Total" value={<strong className="tabular-nums">{formatMoney(d.total)}</strong>} />
            {!d.isNote && <Detail label="Saldo" value={<strong className="tabular-nums">{formatMoney(d.balance)}</strong>} />}
            <Detail label="Estado" value={statusOf(d, todayIso())} />
            <Detail label="Quedan" value={d.quedanNumber} />
            <Detail label="Orden de compra" value={d.orderNo} /><Detail label="Comprobante de retención" value={d.withholdingNo} />
            <Detail label="Observaciones" value={d.notes} /><Detail label="Motivo de anulación" value={d.voidReason} />
            <Detail label="Código de generación" value={d.generationCode && <span className="break-all font-mono text-xs">{d.generationCode}</span>} />
            <Detail label="Partida" value={d.entry ? `${d.entry.number} (${d.entry.period})` : ''} />
          </Details>
          {d.movements.length > 0 && <Movements rows={d.movements} onVoid={can('ap.payment.void') ? setVoiding : undefined} />}
          {d.stockLines.length > 0 && inventory && can('inv.item.view') && <StockTable lines={d.stockLines} />}
          {d.entryLines.length > 0 && <><SectionTitle>{d.entry ? 'Partida contable' : 'Partida que se va a crear al provisionar'}</SectionTitle><EntryTable lines={d.entryLines} /></>}
          {d.isOpening && <Alert kind="info">Saldo inicial: contabilidad ya lo tenía, por eso no genera partida.</Alert>}
          <div className="mt-4"><Attachments entity="ap.document" entityId={d.id} canEdit={d.status === 'open' && can('ap.document.edit')} /></div>
        </>
      )}
      {voiding === 'document' && d && (
        <VoidDialog url={`${AP_DOCS}/${d.id}/void`} label={`${d.typeCode} ${d.number}`} onClose={() => setVoiding(null)}
          explain="Se deja sin efecto su partida y, si ingresó mercadería, sale del inventario. Un comprobante con abonos o notas no se puede anular." />
      )}
      {voiding && voiding !== 'document' && (
        <VoidDialog url={`${AP_API}/payments/${voiding.id}/void`} label={`abono ${voiding.reference}`} onClose={() => setVoiding(null)}
          explain="Los comprobantes que pagaba recuperan su saldo y se deja sin efecto su partida, si tenía." />
      )}
    </div>
  )
}

function Movements({ rows, onVoid }: { rows: ApMovement[]; onVoid?: (m: ApMovement) => void }) {
  return (
    <>
      <SectionTitle>Abonos y notas</SectionTitle>
      <Table aria-label="Abonos y notas">
        <thead><tr><Th className="w-28">Fecha</Th><Th>Referencia</Th><Th>Detalle</Th><Th className="w-32 text-right">Aumenta</Th><Th className="w-32 text-right">Disminuye</Th><Th className="w-24" /></tr></thead>
        <tbody>
          {rows.map((m) => (
            <tr key={`${m.kind}-${m.id}`}>
              <Td>{formatDate(m.date)}</Td><Td>{m.reference}</Td><Td>{m.kind === 'note' ? 'Nota' : m.manual ? 'Abono registrado aquí' : 'Pago desde Bancos'}{m.reason && `: ${m.reason}`}</Td>
              <MoneyTd value={m.effect === 'increase' ? m.amount : null} /><MoneyTd value={m.effect === 'decrease' ? m.amount : null} />
              <Td>{m.manual && onVoid && <Button size="sm" onClick={() => onVoid(m)}>Anular</Button>}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  )
}

function StockTable({ lines }: { lines: ApDocument['stockLines'] }) {
  const items = useItems(true)
  const byId = new Map((items.data ?? []).map((i) => [i.id, i]))
  return (
    <>
      <SectionTitle>Mercadería ingresada</SectionTitle>
      <Table aria-label="Mercadería ingresada">
        <thead><tr><Th className="w-36">Código</Th><Th>Producto</Th><Th className="w-28">Lote</Th><Th className="w-28 text-right">Cantidad</Th><Th className="w-32 text-right">Total</Th></tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <Td className="font-mono text-xs">{byId.get(l.itemId)?.code}</Td><Td>{byId.get(l.itemId)?.name}</Td><Td>{l.lotNo}</Td>
              <Td className="text-right tabular-nums">{formatQty(l.quantity)}</Td><MoneyTd value={l.total} />
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  )
}
