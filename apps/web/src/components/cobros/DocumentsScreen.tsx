'use client'

import { useState } from 'react'
import { addMoney, AR_KIND_LABELS, isZeroMoney, subMoney, type ArDocument } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { todayIso } from '@/components/inventario/format'
import { CustomerPicker, noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { Button, cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { MoneyTd, rowClass, Table, Td, Th } from '@/components/ui/table'
import { DocumentDialog } from './DocumentDialog'
import { ManualDialog } from './ManualDialog'
import { AR, isCredit } from './use-cobros'

// Cartera: facturas y cargos pendientes, y abonos sin aplicar (legacy cxmdocu).
export function DocumentsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [customer, setCustomer] = useState<SupplierValue>(noSupplier)
  const [all, setAll] = useState(false)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<ArDocument | null>(null)
  const [manual, setManual] = useState<'charge' | 'credit' | null>(null)
  const list = useApi<ArDocument[]>(`${AR}/documents`, { partyId: customer.party?.id, all: all ? 1 : undefined })
  const q = search.trim().toLowerCase()
  const rows = (list.data ?? []).filter((d) => !q || d.number.toLowerCase().includes(q) || d.concept?.toLowerCase().includes(q))
  const today = todayIso()
  const live = rows.filter((d) => d.status === 'vigente')
  const owed = addMoney('0.00', ...live.filter((d) => !isCredit(d.kind)).map((d) => d.balance))
  const favour = addMoney('0.00', ...live.filter((d) => isCredit(d.kind)).map((d) => d.balance))
  return (
    <div>
      <PageHeader title="Documentos por cobrar" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Cliente" className="w-80"><CustomerPicker value={customer} onChange={setCustomer} placeholder="Todos los clientes" /></Field>
        <Field label="Número o concepto"><Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
        <div className="pb-1.5"><Checkbox label="Incluir los ya pagados" checked={all} onChange={(e) => setAll(e.target.checked)} /></div>
        {can('ar.document.create') && <div className="flex gap-2 pb-0.5"><Button onClick={() => setManual('charge')}>Agregar cargo</Button><Button onClick={() => setManual('credit')}>Agregar abono</Button></div>}
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && !rows.length && <p className="py-6 text-sm text-gray-500">{q ? 'Ningún documento coincide con la búsqueda.' : 'No hay documentos pendientes.'}</p>}
      {rows.length > 0 && (
        <Table aria-label="Documentos por cobrar">
          <thead><tr><Th className="w-24">Fecha</Th><Th className="w-32">Tipo</Th><Th className="w-28">Número</Th><Th className="min-w-[11rem]">Cliente</Th><Th>Concepto</Th><Th className="w-24">Vence</Th><Th className="w-28 text-right">Monto</Th><Th className="w-28 text-right">Debe</Th><Th className="w-28 text-right">A favor</Th></tr></thead>
          <tbody>
            {rows.map((d) => {
              const late = !isCredit(d.kind) && !isZeroMoney(d.balance) && (d.dueDate ?? d.date) < today
              return (
                <tr key={d.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer', d.status === 'anulado' && 'text-gray-400 line-through')} onClick={() => setOpen(d)} onKeyDown={(e) => e.key === 'Enter' && setOpen(d)}>
                  <Td>{formatDate(d.date)}</Td><Td>{AR_KIND_LABELS[d.kind]}</Td><Td className="font-mono text-xs">{d.number}</Td><Td>{d.partyName}</Td><Td>{d.concept}</Td>
                  <Td className={cx(late && 'font-medium text-red-700')}>{isCredit(d.kind) ? '' : formatDate(d.dueDate ?? d.date)}{late && <span className="block text-xs">Vencido</span>}</Td>
                  <MoneyTd value={d.total} /><MoneyTd value={isCredit(d.kind) ? null : d.balance} /><MoneyTd value={isCredit(d.kind) ? d.balance : null} />
                </tr>
              )
            })}
            <tr><Td colSpan={7} className="font-semibold">Total (saldo neto {formatMoney(subMoney(owed, favour))})</Td><MoneyTd bold showZero value={owed} /><MoneyTd bold value={favour} /></tr>
          </tbody>
        </Table>
      )}
      <p className="mt-2 text-xs text-gray-600">Los anticipos sin aplicar de los recibos se ven en Recibos de cobro y en el estado de cuenta.</p>
      {open && <DocumentDialog doc={open} onClose={() => setOpen(null)} />}
      {manual && <ManualDialog kind={manual} customer={customer} onClose={() => setManual(null)} />}
    </div>
  )
}
