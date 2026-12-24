'use client'

import { useState } from 'react'
import { addMoney, RECEIPT_FORM_LABELS, RECEIPT_FORMS, type Receipt, type ReceiptForm } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { useWorkPeriod } from '@/lib/work-period'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, rowClass, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { lastDay } from '@/components/inventario/DocumentsScreen'
import { ReceiptEditor } from './ReceiptEditor'
import { ReceiptView } from './ReceiptView'
import { AR } from './use-cobros'

type Mode = { kind: 'list' } | { kind: 'new' } | { kind: 'view'; id: string }
export const receiptState = (r: Receipt) =>
  r.checkStatus === 'rechazado' ? 'Cheque rechazado' : r.status === 'anulado' ? 'Anulado' : r.depositId ? 'Remesado' : r.form === 'EF' || r.form === 'CH' ? 'En caja' : 'En banco'

// Recibos de cobro (legacy cxmreci).
export function ReceiptsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [form, setForm] = useState<ReceiptForm | ''>('')
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const list = useApi<Receipt[]>(`${AR}/receipts`, { from: `${period}-01`, to: lastDay(period), form: form || undefined })
  const q = search.trim().toLowerCase()
  const rows = (list.data ?? []).filter((r) => !q || [r.number, r.partyName, r.checkNumber, r.reference].some((v) => v?.toLowerCase().includes(q)))
  const back = () => setMode({ kind: 'list' })

  if (mode.kind === 'new') return <ReceiptEditor onClose={back} onSaved={(id) => setMode({ kind: 'view', id })} />
  if (mode.kind === 'view') {
    const at = rows.findIndex((r) => r.id === mode.id)
    const go = (r?: Receipt) => (r ? () => setMode({ kind: 'view', id: r.id }) : undefined)
    return <ReceiptView key={mode.id} id={mode.id} onClose={back} previous={go(rows[at + 1])} next={at > 0 ? go(rows[at - 1]) : undefined} />
  }
  const live = rows.filter((r) => r.status === 'vigente' && r.checkStatus !== 'rechazado')
  return (
    <div>
      <PageHeader title="Recibos de cobro" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{ agregar: can('ar.receipt.create') ? () => setMode({ kind: 'new' }) : undefined, buscar: () => document.getElementById('receipts-search')?.focus() }} />
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Forma de pago">
          <Select value={form} onChange={(e) => setForm(e.target.value as ReceiptForm | '')}>
            <option value="">Todas</option>{RECEIPT_FORMS.map((f) => <option key={f} value={f}>{RECEIPT_FORM_LABELS[f]}</option>)}
          </Select>
        </Field>
        <Field label="Número, cliente o cheque"><Input id="receipts-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && !rows.length && <p className="py-6 text-sm text-gray-500">{q ? 'Ningún recibo coincide con la búsqueda.' : 'No hay recibos en el mes.'}</p>}
      {rows.length > 0 && (
        <Table aria-label="Recibos">
          <thead><tr><Th className="w-24">Fecha</Th><Th className="w-24">Recibo</Th><Th className="min-w-[11rem]">Cliente</Th><Th className="w-28">Forma</Th><Th className="w-40">Cheque o referencia</Th><Th className="w-28 text-right">Monto</Th><Th className="w-28 text-right">Sin aplicar</Th><Th className="w-32">Estado</Th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer', r.status === 'anulado' && 'text-gray-400 line-through')}
                onClick={() => setMode({ kind: 'view', id: r.id })} onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: r.id })}>
                <Td>{formatDate(r.date)}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{r.partyName}</Td><Td>{RECEIPT_FORM_LABELS[r.form]}</Td>
                <Td>{r.form === 'CH' ? `${r.checkNumber} ${r.bank ?? ''}` : r.reference}{r.checkDate && r.checkDate > r.date && <span className="block text-xs text-amber-800">Cobrar el {formatDate(r.checkDate)}</span>}</Td>
                <MoneyTd value={r.amount} showZero /><MoneyTd value={r.unapplied} /><Td>{receiptState(r)}</Td>
              </tr>
            ))}
            <tr><Td colSpan={5} className="font-semibold">Total vigente</Td><MoneyTd bold showZero value={addMoney('0.00', ...live.map((r) => r.amount))} /><MoneyTd bold value={addMoney('0.00', ...live.map((r) => r.unapplied))} /><Td /></tr>
          </tbody>
        </Table>
      )}
    </div>
  )
}
