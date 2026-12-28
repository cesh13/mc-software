'use client'

import { Fragment, useState } from 'react'
import { addMoney, lastDayOfPeriod, type Aging, type AgingBasis, type ApControl, type ScheduleWeek, type SupplierStatement } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { useWorkPeriod } from '@/lib/work-period'
import { ReportShell } from '@/components/inventario/ReportShell'
import { todayIso } from '@/components/inventario/format'
import { SectionTitle } from '@/components/modulo/detail'
import { AP_API, useModuleQuery } from '@/components/modulo/use-module'
import { noSupplier, SupplierPicker } from '@/components/terceros/SupplierPicker'
import { DateInput } from '@/components/ui/date-input'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { agingDoc, controlDoc, scheduleDoc, statementDoc } from './export-docs'

const REPORTS = `${AP_API}/reports`

export function AgingScreen() {
  const [at, setAt] = useState(todayIso())
  const [basis, setBasis] = useState<AgingBasis>('due')
  const [detail, setDetail] = useState(false)
  const [supplier, setSupplier] = useState(noSupplier)
  const report = useModuleQuery<Aging>(`${REPORTS}/aging`, { at, basis, partyId: supplier.party?.id }, !!at)
  const a = report.data
  const subtitle = [supplier.party?.name, `Al ${formatDate(at)}`, basis === 'due' ? 'días desde el vencimiento' : 'días desde la fecha del comprobante'].filter(Boolean).join(' · ')
  return (
    <ReportShell title="Antigüedad de saldos" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!a && !a.rows.length}
      emptyMessage="No hay saldos por pagar a esa fecha." exportDoc={a?.rows.length ? () => agingDoc(a, subtitle, detail) : null} filters={
        <>
          <Field label="Al"><DateInput value={at} onChange={setAt} /></Field>
          <Field label="Contar los días desde">
            <Select value={basis} onChange={(e) => setBasis(e.target.value as AgingBasis)}><option value="due">El vencimiento</option><option value="issue">La fecha del comprobante</option></Select>
          </Field>
          <Field label="Proveedor" className="w-72"><SupplierPicker value={supplier} onChange={setSupplier} /></Field>
          <Checkbox label="Ver cada comprobante" checked={detail} onChange={(e) => setDetail(e.target.checked)} />
        </>
      }>
      {a && (
        <Table aria-label="Antigüedad de saldos">
          <thead><tr><Th className="w-28">Código</Th><Th>Proveedor</Th>{a.labels.map((l) => <Th key={l} className="w-28 text-right">{l}</Th>)}<Th className="w-32 text-right">Total</Th></tr></thead>
          <tbody>
            {a.rows.map((r) => (
              <Fragment key={r.partyId}>
                <tr className={detail ? 'font-semibold' : ''}><Td className="font-mono text-xs">{r.partyCode}</Td><Td>{r.partyName}</Td>{r.buckets.map((b, i) => <MoneyTd key={i} value={b} />)}<MoneyTd value={r.total} bold /></tr>
                {detail && a.documents.filter((d) => d.partyId === r.partyId).map((d) => (
                  <tr key={d.id} className="text-gray-600"><Td className="pl-5 font-mono text-xs">{d.typeCode}</Td><Td>{d.number} · vence {formatDate(d.dueDate)}{d.days > 0 && ` · ${d.days} días`}</Td>
                    {a.labels.map((_, i) => <MoneyTd key={i} value={i === d.bucket ? d.balance : null} />)}<MoneyTd value={d.balance} /></tr>
                ))}
              </Fragment>
            ))}
            <tr><Td colSpan={2} className="text-right font-semibold">Total</Td>{a.totals.map((b, i) => <MoneyTd key={i} value={b} bold showZero />)}<MoneyTd value={a.total} bold showZero /></tr>
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}

export function StatementScreen() {
  const [period] = useWorkPeriod()
  const [from, setFrom] = useState(`${period.slice(0, 4)}-01-01`)
  const [to, setTo] = useState(lastDayOfPeriod(period))
  const [supplier, setSupplier] = useState(noSupplier)
  const report = useModuleQuery<SupplierStatement>(`${REPORTS}/statement`, { partyId: supplier.party?.id, from, to }, !!supplier.party && !!from && !!to)
  const s = report.data
  const subtitle = `${supplier.party ? `${supplier.party.code} ${supplier.party.name} · ` : ''}Del ${formatDate(from)} al ${formatDate(to)}`
  return (
    <ReportShell title="Estado de cuenta de proveedor" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!s} emptyMessage="Elija el proveedor."
      exportDoc={s ? () => statementDoc(s, subtitle) : null} filters={
        <>
          <Field label="Proveedor" className="w-72"><SupplierPicker value={supplier} onChange={setSupplier} /></Field>
          <Field label="Desde"><DateInput value={from} onChange={setFrom} /></Field><Field label="Hasta"><DateInput value={to} onChange={setTo} /></Field>
        </>
      }>
      {s && (
        <Table aria-label="Estado de cuenta">
          <thead><tr><Th className="w-28">Fecha</Th><Th className="w-40">Documento</Th><Th>Detalle</Th><Th className="w-32 text-right">Compras</Th><Th className="w-32 text-right">Abonos</Th><Th className="w-32 text-right">Saldo</Th></tr></thead>
          <tbody>
            <tr><Td colSpan={5} className="font-semibold">Saldo anterior</Td><MoneyTd value={s.opening} bold showZero /></tr>
            {s.rows.map((r, i) => <tr key={i}><Td>{formatDate(r.date)}</Td><Td>{r.reference}</Td><Td>{r.detail}</Td><MoneyTd value={r.charge} /><MoneyTd value={r.payment} /><MoneyTd value={r.balance} showZero /></tr>)}
            <tr><Td colSpan={3} className="text-right font-semibold">Saldo final</Td><MoneyTd value={s.totalCharges} bold /><MoneyTd value={s.totalPayments} bold /><MoneyTd value={s.closing} bold showZero /></tr>
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}

export function ScheduleScreen() {
  const [to, setTo] = useState('')
  const [supplier, setSupplier] = useState(noSupplier)
  const report = useModuleQuery<ScheduleWeek[]>(`${REPORTS}/schedule`, { to: to || undefined, partyId: supplier.party?.id })
  const weeks = report.data ?? []
  const subtitle = [supplier.party?.name, to ? `Vencen hasta el ${formatDate(to)}` : 'Todo lo pendiente'].filter(Boolean).join(' · ')
  return (
    <ReportShell title="Programación de pagos" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !weeks.length} emptyMessage="No hay pagos pendientes."
      exportDoc={weeks.length ? () => scheduleDoc(weeks, subtitle) : null} filters={
        <><Field label="Vencen hasta"><DateInput value={to} onChange={setTo} /></Field><Field label="Proveedor" className="w-72"><SupplierPicker value={supplier} onChange={setSupplier} /></Field></>
      }>
      {weeks.map((w) => (
        <section key={w.overdue ? 'overdue' : w.weekEnding}>
          <SectionTitle>{w.overdue ? <span className="text-red-700">Vencidos</span> : `Semana que termina el ${formatDate(w.weekEnding)}`} · {formatMoney(w.total)}</SectionTitle>
          <Table>
            <thead><tr><Th className="w-28">Vence</Th><Th>Proveedor</Th><Th className="w-20">Tipo</Th><Th className="w-36">Número</Th><Th className="w-28">Quedan</Th><Th className="w-32 text-right">Saldo</Th></tr></thead>
            <tbody>{w.documents.map((d) => <tr key={d.id}><Td>{formatDate(d.dueDate)}</Td><Td>{d.partyName}</Td><Td className="font-mono text-xs">{d.typeCode}</Td><Td>{d.number}</Td><Td>{d.quedanNumber}</Td><MoneyTd value={d.balance} /></tr>)}</tbody>
          </Table>
        </section>
      ))}
      <p className="mt-3 text-right text-sm font-semibold tabular-nums">Total {formatMoney(addMoney(...weeks.map((w) => w.total)))}</p>
    </ReportShell>
  )
}

export function ControlScreen() {
  const [at, setAt] = useState(todayIso())
  const report = useModuleQuery<ApControl>(`${REPORTS}/control`, { at }, !!at)
  const c = report.data
  const subtitle = `Al ${formatDate(at)}`
  return (
    <ReportShell title="Comparar con contabilidad" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!c && !c.rows.length}
      emptyMessage="No hay cuentas de proveedores que comparar." exportDoc={c?.rows.length ? () => controlDoc(c, subtitle) : null} filters={<Field label="Al"><DateInput value={at} onChange={setAt} /></Field>}>
      {c && (
        <>
          <Table aria-label="Comparación con contabilidad">
            <thead><tr><Th className="w-40">Cuenta</Th><Th>Nombre</Th><Th className="w-40 text-right">Según comprobantes</Th><Th className="w-40 text-right">Según contabilidad</Th><Th className="w-32 text-right">Diferencia</Th></tr></thead>
            <tbody>{c.rows.map((r) => <tr key={r.accountId}><Td className="font-mono text-xs">{r.accountCode}</Td><Td>{r.accountName}</Td><MoneyTd value={r.documents} showZero /><MoneyTd value={r.ledger} showZero /><MoneyTd value={r.difference} bold /></tr>)}</tbody>
          </Table>
          <p className="mt-2 text-sm text-gray-600">Comprobantes sin provisionar a esa fecha: <strong>{formatMoney(c.unposted)}</strong>. Contabilidad todavía no los tiene.</p>
        </>
      )}
    </ReportShell>
  )
}
