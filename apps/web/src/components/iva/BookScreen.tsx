'use client'

import { useState } from 'react'
import { periodLabel, type BookReport, type BookRow, type TaxBook } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { useWorkPeriod } from '@/lib/work-period'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ReportShell } from '@/components/inventario/ReportShell'
import { SupplierPicker, noSupplier } from '@/components/terceros/SupplierPicker'
import { bookDoc, idOf } from './export-docs'
import { useTaxQuery, useTaxSettings } from './use-tax'

export type LegalBook = Exclude<TaxBook, 'renta_retenida'>
const TITLES: Record<LegalBook, string> = {
  compras: 'Libro de compras',
  ventas_contribuyente: 'Libro de ventas a contribuyentes',
  ventas_consumidor: 'Libro de ventas a consumidor final',
}
export type Signer = { name: string; title: string }

// The three legal books, on screen and as PDF or Excel with their signatures.
export function BookScreen({ book }: { book: LegalBook }) {
  const [month, setMonth] = useWorkPeriod()
  const [to, setTo] = useState<string | null>(null)
  const [party, setParty] = useState(noSupplier)
  const [group, setGroup] = useState('')
  const last = to && to > month ? to : month
  const report = useTaxQuery<BookReport>(`/books/${book}`, { from: month, to: last, partyId: party.party?.id })
  const signers = useTaxSettings().value<Signer[]>('signers') ?? []
  const data = report.data
  const rows = (data?.rows ?? []).filter((r) => !group || r.prefix === group)
  const title = TITLES[book]
  const subtitle = [last === month ? periodLabel(month) : `${periodLabel(month)} a ${periodLabel(last)}`, party.party?.name].filter(Boolean).join(' · ')
  return (
    <ReportShell title={title} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!data?.rows.length}
      emptyMessage="No hay documentos en el período." exportDoc={data ? () => bookDoc(data, rows, title, subtitle, signers, !group) : null}
      filters={(
        <>
          <Field label="Desde"><PeriodInput value={month} onChange={setMonth} /></Field>
          <Field label="Hasta"><PeriodInput value={last} onChange={setTo} /></Field>
          {book !== 'ventas_consumidor' && (
            <Field label={book === 'compras' ? 'Proveedor' : 'Cliente'} className="w-64">
              <SupplierPicker role={book === 'compras' ? 'supplier' : 'customer'} value={party} onChange={setParty} />
            </Field>
          )}
          <Field label="Mostrar">
            <Select value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">Todos</option>
              {data?.groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </Select>
          </Field>
        </>
      )}>
      {data && (
        <div className="flex flex-col gap-4">
          <BookTable report={data} rows={rows} partials={!group} />
          {data.consumerVat && !group && <VatBox report={data} />}
          {signers.length > 0 && (
            <div className="hidden justify-around pt-16 text-center text-sm print:flex">
              {signers.map((s) => <div key={s.name} className="w-64 border-t border-gray-800 pt-1">{s.name}<br />{s.title}</div>)}
            </div>
          )}
        </div>
      )}
    </ReportShell>
  )
}

function BookTable({ report, rows, partials }: { report: BookReport; rows: BookRow[]; partials: boolean }) {
  const consumer = report.book === 'ventas_consumidor'
  const lead = consumer ? 3 : 5
  // Columns with nothing in the period only take room, except the usual ones.
  const columns = report.columns.filter((c) => c.key === 'total' || rows.some((r) => !/^-?0*\.?0*$/.test(r.amounts[c.key]!)))
  return (
    <Table aria-label="Detalle del libro" className="text-xs">
      <thead>
        <tr>
          <Th className="w-12">Corr.</Th><Th className="w-20">Fecha</Th><Th>{consumer ? 'Del – al' : 'Comprobante'}</Th>
          {!consumer && <><Th>Registro</Th><Th>Nombre</Th></>}
          {columns.map((c) => <Th key={c.key} className="text-right">{c.label}</Th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, n) => (
          <tr key={r.id} className={rowClass}>
            <Td className="tabular-nums">{n + 1}</Td><Td>{formatDate(r.date)}</Td>
            <Td className="break-all font-mono">{report.book === 'compras' ? `${r.prefix} ` : ''}{r.number}{r.numberTo ? ` – ${r.numberTo}` : ''}</Td>
            {!consumer && <><Td className="font-mono">{idOf(r)}</Td><Td>{r.name}</Td></>}
            {columns.map((c) => <MoneyTd key={c.key} value={r.amounts[c.key]} />)}
          </tr>
        ))}
      </tbody>
      {partials && (
        <tfoot>
          {report.groups.map((g) => (
            <tr key={g.key} className="bg-gray-50">
              <Td colSpan={lead} className="text-right">Parcial de {g.label.toLowerCase()} ({g.count})</Td>
              {columns.map((c) => <MoneyTd key={c.key} value={g.totals[c.key]} />)}
            </tr>
          ))}
          <tr className="bg-gray-100">
            <Td colSpan={lead} className="text-right font-semibold">Totales</Td>
            {columns.map((c) => <MoneyTd key={c.key} value={report.totals[c.key]} bold showZero />)}
          </tr>
        </tfoot>
      )}
    </Table>
  )
}

function VatBox({ report }: { report: BookReport }) {
  const v = report.consumerVat!
  const line = (label: string, value: string, strong = false) => (
    <div className={cx('flex justify-between gap-8', strong && 'font-semibold')}><span>{label}</span><span className="tabular-nums">{formatMoney(value)}</span></div>
  )
  return (
    <section className="max-w-md rounded-md border border-gray-200 bg-white p-3 text-sm">
      <h2 className="mb-1 font-semibold">Cálculo del débito fiscal de consumidor final</h2>
      {line('Total de venta gravada', v.gross)}
      {line('Ventas netas gravadas', v.net)}
      {line(`Débito fiscal (${v.vatRate} %)`, v.vat, true)}
    </section>
  )
}
