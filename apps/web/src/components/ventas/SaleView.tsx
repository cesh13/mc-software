'use client'

import { useState } from 'react'
import { SALE_TYPE_LABELS, type SaleDocument } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { useApi, useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Item } from '@/components/ui/reason-dialog'
import { MoneyTd, rowClass, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { formatCost, formatQty } from '@/components/inventario/format'
import { CreditNoteDialog } from './CreditNoteDialog'
import { DebitNoteDialog } from './DebitNoteDialog'
import { DteBadge } from './DteBadge'
import { DteNotice } from './DteNotice'
import { SalePrint } from './SalePrint'
import { TotalsPanel } from './TotalsPanel'
import { SALES, useSalespeople } from './use-sales'
import { VoidSaleDialog } from './VoidSaleDialog'

type Props = { id: string; onClose: () => void; onOpen: (id: string) => void; previous?: () => void; next?: () => void }

export function SaleView({ id, onClose, onOpen, previous, next }: Props) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const doc = useApi<SaleDocument>(`${SALES}/documents/${id}`, {}, { refetchInterval: false })
  const people = useSalespeople(true)
  const [dialog, setDialog] = useState<'void' | 'credit' | 'debit' | null>(null)
  const correct = useApiMutation(() => apiFetch(`${SALES}/documents/${id}/correct`, { json: {} }))
  const d = doc.data
  const live = d?.status === 'emitido'
  const seller = people.data?.find((s) => s.id === d?.salespersonId)
  return (
    <div>
      <div className="print:hidden">
        <PageHeader title={d ? `${SALE_TYPE_LABELS[d.type]} ${d.number}` : 'Documento de venta'} subtitle={d?.status === 'anulado' ? 'ANULADO' : empresa.name} />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ActionToolbar shortcuts={!dialog} actions={{
            anterior: previous, siguiente: next, anular: live && can('sal.document.void') ? () => setDialog('void') : undefined,
            imprimir: d ? openPrintPreview : undefined, cancelar: onClose,
          }} />
          {live && d.type === 'C' && can('sal.note.create') && (
            <><Button onClick={() => setDialog('credit')}>Nota de crédito</Button><Button onClick={() => setDialog('debit')}>Nota de débito</Button></>
          )}
        </div>
        {doc.isLoading && <Loading />}
        {doc.error != null && <Alert>{errorMessage(doc.error)}</Alert>}
        {d?.dte && <DteNotice dte={d.dte} correcting={correct.isPending} error={correct.error} onCorrect={live && can('sal.document.create') ? () => correct.mutate(undefined) : undefined} />}
      </div>
      {d && (
        <div className="print:hidden">
          <div className="mb-3 grid gap-4 xl:grid-cols-[1fr_18rem]">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 self-start text-sm lg:grid-cols-4">
              <Item label="Cliente">{d.customerName}</Item>
              <Item label="NRC · NIT o DUI">{[d.customer.nrc, d.customer.nit ?? d.customer.dui ?? d.customer.otherDocument].filter(Boolean).join(' · ')}</Item>
              <Item label="Fecha">{formatDate(d.date)} {d.time.slice(0, 5)}</Item>
              <Item label="Forma de pago">{d.condition === 'credito' ? `Crédito, vence ${formatDate(d.dueDate)}` : 'Contado'}</Item>
              {seller && <Item label="Vendedor">{seller.name}</Item>}
              {d.purchaseOrder && <Item label="Orden de compra">{d.purchaseOrder}</Item>}
              {d.originalNumber && <Item label="Aplicada a"><button className="text-blue-700 underline" onClick={() => onOpen(d.originalId!)}>Crédito fiscal {d.originalNumber}</button></Item>}
              {d.dte && <><Item label="Número de control"><span className="font-mono text-xs">{d.dte.controlNo}</span></Item><Item label="Código de generación"><span className="break-all font-mono text-xs">{d.dte.generationCode}</span></Item></>}
              {d.notes && <Item label="Observaciones">{d.notes}</Item>}
              {d.voidReason && <Item label="Motivo de anulación">{d.voidReason}</Item>}
              {d.totalCost !== undefined && <Item label="Costo de venta">{formatMoney(d.totalCost)}</Item>}
            </dl>
            <TotalsPanel className="hidden xl:block" type={d.type} totals={d} />
          </div>
          <LinesTable doc={d} />
          <TotalsPanel className="ml-auto mt-3 max-w-xs xl:hidden" type={d.type} totals={d} />
          {d.related.length > 0 && (
            <section className="mt-4">
              <h2 className="mb-1 text-sm font-semibold">Notas de este documento</h2>
              <Table aria-label="Notas"><tbody>{d.related.map((r) => (
                <tr key={r.id} className={`${rowClass} cursor-pointer`} onClick={() => onOpen(r.id)}>
                  <Td>{formatDate(r.date)}</Td><Td>{SALE_TYPE_LABELS[r.type]} {r.number}</Td><Td>{r.status === 'anulado' ? 'Anulada' : <DteBadge state={r.dteState} />}</Td><MoneyTd value={r.total} showZero />
                </tr>))}</tbody></Table>
            </section>
          )}
        </div>
      )}
      {d && <SalePrint doc={d} />}
      {d && dialog === 'void' && <VoidSaleDialog doc={d} onClose={() => setDialog(null)} />}
      {d && dialog === 'credit' && <CreditNoteDialog doc={d} onClose={() => setDialog(null)} onSaved={onOpen} />}
      {d && dialog === 'debit' && <DebitNoteDialog doc={d} onClose={() => setDialog(null)} onSaved={onOpen} />}
    </div>
  )
}

function LinesTable({ doc }: { doc: SaleDocument }) {
  const returned = doc.lines.some((l) => l.returnedQty && l.returnedQty !== '0')
  return (
    <Table aria-label="Líneas">
      <thead>
        <tr>
          <Th className="w-8">#</Th><Th className="w-32">Producto</Th><Th>Descripción</Th><Th className="w-24">Lote</Th><Th className="w-24 text-right">Unidades</Th>
          {returned && <Th className="w-24 text-right">Devueltas</Th>}<Th className="w-28 text-right">Precio unit.</Th><Th className="w-20 text-right">% Desc.</Th><Th className="w-28 text-right">SubTotal</Th>
        </tr>
      </thead>
      <tbody>
        {doc.lines.map((l) => (
          <tr key={l.id}>
            <Td className="text-xs text-gray-400">{l.lineNo}</Td><Td className="font-mono text-xs">{l.code}</Td>
            <Td>{l.description}{l.tax !== 'gravado' && <span className="text-xs text-gray-500"> · {l.tax === 'exento' ? 'exento' : 'no sujeto'}</span>}</Td><Td>{l.lotNo}</Td>
            <Td className="text-right tabular-nums">{formatQty(l.quantity)}</Td>{returned && <Td className="text-right tabular-nums">{formatQty(l.returnedQty)}</Td>}
            <Td className="text-right tabular-nums">{formatCost(l.unitPrice)}</Td><Td className="text-right tabular-nums">{l.discountPct === '0' ? '' : formatQty(l.discountPct)}</Td><MoneyTd value={l.amount} showZero />
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
