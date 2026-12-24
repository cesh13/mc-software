'use client'

import { useState } from 'react'
import { SALE_TYPE_LABELS, SALE_TYPES, type SaleSummary, type SaleType } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { useDebounced } from '@/lib/use-debounced'
import { useWorkPeriod } from '@/lib/work-period'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, rowClass, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { lastDay } from '@/components/inventario/DocumentsScreen'
import { DteBadge } from './DteBadge'
import { SaleEditor } from './SaleEditor'
import { SaleView } from './SaleView'
import { SALES } from './use-sales'

type Mode = { kind: 'list' } | { kind: 'new' } | { kind: 'view'; id: string }

// Créditos fiscales, facturas, exportaciones y notas (legacy inmfac01, inmfac05, inmdevo).
export function SalesScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [type, setType] = useState<SaleType | ''>('')
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const q = useDebounced(search.trim())
  // A search looks in every month.
  const range = q ? {} : { from: `${period}-01`, to: lastDay(period) }
  const docs = useApi<SaleSummary[]>(`${SALES}/documents`, { ...range, type: type || undefined, q: q || undefined })
  const rows = docs.data ?? []
  const list = () => setMode({ kind: 'list' })

  if (mode.kind === 'new') return <SaleEditor onClose={list} onSaved={(id) => setMode({ kind: 'view', id })} />
  if (mode.kind === 'view') {
    const at = rows.findIndex((r) => r.id === mode.id)
    const go = (r?: SaleSummary) => (r ? () => setMode({ kind: 'view', id: r.id }) : undefined)
    return <SaleView key={mode.id} id={mode.id} onClose={list} onOpen={(id) => setMode({ kind: 'view', id })} previous={go(rows[at + 1])} next={at > 0 ? go(rows[at - 1]) : undefined} />
  }
  return (
    <div>
      <PageHeader title="Facturación" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{ agregar: can('sal.document.create') ? () => setMode({ kind: 'new' }) : undefined, buscar: () => document.getElementById('sales-search')?.focus() }} />
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Tipo de documento">
          <Select value={type} onChange={(e) => setType(e.target.value as SaleType | '')}>
            <option value="">Todos</option>
            {SALE_TYPES.map((t) => <option key={t} value={t}>{SALE_TYPE_LABELS[t]}</option>)}
          </Select>
        </Field>
        <Field label="Número o cliente"><Input id="sales-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      </div>
      {docs.isLoading && <Loading />}
      {docs.error != null && <Alert>{errorMessage(docs.error)}</Alert>}
      {docs.data && !rows.length && <p className="py-6 text-sm text-gray-500">{q ? 'Ningún documento coincide con la búsqueda.' : 'No hay documentos en el mes.'}</p>}
      {rows.length > 0 && (
        <Table aria-label="Documentos de venta">
          <thead>
            <tr>
              <Th className="w-24">Fecha</Th><Th className="w-40">Tipo</Th><Th className="w-28">Número</Th><Th className="min-w-[12rem]">Cliente</Th><Th className="w-20">Pago</Th>
              <Th className="w-24">Vence</Th><Th className="w-28 text-right">Total</Th><Th className="w-44">Factura electrónica</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer', d.status === 'anulado' && 'text-gray-400 line-through')}
                onClick={() => setMode({ kind: 'view', id: d.id })} onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: d.id })}>
                <Td>{formatDate(d.date)}</Td><Td>{SALE_TYPE_LABELS[d.type]}</Td><Td className="font-mono text-xs">{d.number}{d.status === 'anulado' && <span className="ml-1 inline-block font-sans">Anulado</span>}</Td><Td>{d.customerName}</Td>
                <Td>{d.condition === 'credito' ? 'Crédito' : 'Contado'}</Td><Td>{d.condition === 'credito' ? formatDate(d.dueDate) : ''}</Td>
                <MoneyTd value={d.total} showZero /><Td><DteBadge state={d.dteState} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  )
}
