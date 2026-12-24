'use client'

import { useState } from 'react'
import { addMoney, isZeroMoney, lastDayOfPeriod, type AvailabilityRow, type BankBalanceRow, type BankBook, type BankDocumentSummary, type CashFlowRow } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { useWorkPeriod } from '@/lib/work-period'
import { ReportShell } from '@/components/inventario/ReportShell'
import { todayIso } from '@/components/inventario/format'
import { BANK_API, useModuleQuery } from '@/components/modulo/use-module'
import { cx } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { useBankAccounts } from './CatalogScreens'
import { availabilityDoc, balancesDoc, bookDoc, cashFlowDoc, checksDoc } from './export-docs'

const REPORTS = `${BANK_API}/reports`

// From / to, starting with the work month.
function useRange() {
  const [period] = useWorkPeriod()
  const [from, setFrom] = useState(`${period}-01`)
  const [to, setTo] = useState(lastDayOfPeriod(period))
  return {
    from, to, ready: !!from && !!to, subtitle: `Del ${formatDate(from)} al ${formatDate(to)}`,
    fields: (
      <>
        <Field label="Desde"><DateInput value={from} onChange={setFrom} /></Field>
        <Field label="Hasta"><DateInput value={to} onChange={setTo} /></Field>
      </>
    ),
  }
}

function useAccountFilter(empty: string) {
  const accounts = useBankAccounts(true)
  const [accountId, setAccountId] = useState('')
  const account = accounts.data?.find((a) => a.id === accountId)
  return {
    accountId, name: account ? `${account.bankName} ${account.number}` : '',
    field: (
      <Field label="Cuenta bancaria" className="w-80">
        <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          <option value="">{empty}</option>
          {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.bankName} · {a.number} - {a.name}</option>)}
        </Select>
      </Field>
    ),
  }
}

export function BalancesScreen() {
  const [at, setAt] = useState(todayIso())
  const report = useModuleQuery<BankBalanceRow[]>(`${REPORTS}/balances`, { at }, !!at)
  const rows = report.data ?? []
  const subtitle = `Al ${formatDate(at)}`
  return (
    <ReportShell title="Saldos en bancos" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length}
      exportDoc={rows.length ? () => balancesDoc(rows, subtitle) : null} filters={<Field label="Al"><DateInput value={at} onChange={setAt} /></Field>}>
      <Table aria-label="Saldos en bancos">
        <thead><tr><Th>Banco</Th><Th className="w-36">Cuenta</Th><Th>Descripción</Th><Th className="w-32 text-right">Saldo</Th><Th className="w-36">Cuenta contable</Th><Th className="w-32 text-right">Saldo contable</Th><Th className="w-28 text-right">Diferencia</Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.accountId}>
              <Td>{r.bankName}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{r.name}</Td><MoneyTd value={r.balance} showZero />
              <Td className="font-mono text-xs" title={r.sharedLedgerAccount ? 'Varias cuentas bancarias usan esta cuenta contable: se comparan juntas.' : undefined}>{r.glAccountCode}{r.sharedLedgerAccount && ' *'}</Td>
              <MoneyTd value={r.ledgerBalance} showZero /><MoneyTd value={r.difference} bold />
            </tr>
          ))}
          <tr><Td colSpan={3} className="text-right font-semibold">Total</Td><MoneyTd value={addMoney(...rows.map((r) => r.balance))} bold showZero /><Td colSpan={3} /></tr>
        </tbody>
      </Table>
      {rows.some((r) => !isZeroMoney(r.difference)) && <p className="mt-2 text-xs text-gray-600">Una diferencia suele ser una partida hecha directamente en contabilidad. Búsquela en Bancos › Movimientos sin documento.</p>}
      {rows.some((r) => r.sharedLedgerAccount) && <p className="mt-1 text-xs text-gray-600">* Varias cuentas bancarias comparten esa cuenta contable; la diferencia es la del conjunto.</p>}
    </ReportShell>
  )
}

export function BankBookScreen() {
  const range = useRange()
  const account = useAccountFilter('Elija…')
  const report = useModuleQuery<BankBook>(`${REPORTS}/book`, { accountId: account.accountId, from: range.from, to: range.to }, range.ready && !!account.accountId)
  const b = report.data
  const subtitle = `${account.name} · ${range.subtitle}`
  return (
    <ReportShell title="Libro auxiliar de bancos" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!b}
      emptyMessage="Elija la cuenta bancaria." exportDoc={b ? () => bookDoc(b, subtitle) : null} filters={<>{account.field}{range.fields}</>}>
      {b && (
        <Table aria-label="Libro auxiliar">
          <thead><tr><Th className="w-24">Fecha</Th><Th className="w-16">Tipo</Th><Th className="w-24">Número</Th><Th>Nombre</Th><Th>Concepto</Th><Th className="w-28 text-right">Entradas</Th><Th className="w-28 text-right">Salidas</Th><Th className="w-32 text-right">Saldo</Th></tr></thead>
          <tbody>
            <tr><Td colSpan={7} className="font-semibold">Saldo anterior</Td><MoneyTd value={b.opening} bold showZero /></tr>
            {b.rows.map((r, i) => (
              <tr key={i}>
                <Td>{formatDate(r.date)}</Td><Td className="font-mono text-xs">{r.typeCode}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{r.payeeName ?? ''}</Td>
                <Td>{r.reversal && 'Anulación: '}{r.concept}</Td><MoneyTd value={r.in} /><MoneyTd value={r.out} /><MoneyTd value={r.balance} showZero />
              </tr>
            ))}
            <tr><Td colSpan={5} className="text-right font-semibold">Saldo final</Td><MoneyTd value={b.totalIn} bold /><MoneyTd value={b.totalOut} bold /><MoneyTd value={b.closing} bold showZero /></tr>
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}

export function AvailabilityScreen() {
  const range = useRange()
  const report = useModuleQuery<AvailabilityRow[]>(`${REPORTS}/availability`, { from: range.from, to: range.to }, range.ready)
  const rows = report.data ?? []
  const keys = ['previous', 'in', 'out', 'balance', 'postDated', 'available'] as const
  return (
    <ReportShell title="Disponibilidad bancaria" subtitle={range.subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length}
      exportDoc={rows.length ? () => availabilityDoc(rows, range.subtitle) : null} filters={range.fields}>
      <Table aria-label="Disponibilidad">
        <thead><tr><Th>Banco</Th><Th className="w-36">Cuenta</Th><Th>Descripción</Th><Th className="w-28 text-right">Saldo anterior</Th><Th className="w-28 text-right">Entradas</Th><Th className="w-28 text-right">Salidas</Th><Th className="w-28 text-right">Saldo</Th><Th className="w-32 text-right">Posfechados</Th><Th className="w-28 text-right">Disponible</Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.accountId}><Td>{r.bankName}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{r.name}</Td>{keys.map((k) => <MoneyTd key={k} value={r[k]} bold={k === 'available'} />)}</tr>
          ))}
          <tr><Td colSpan={3} className="text-right font-semibold">Total</Td>{keys.map((k) => <MoneyTd key={k} value={addMoney(...rows.map((r) => r[k]))} bold showZero />)}</tr>
        </tbody>
      </Table>
    </ReportShell>
  )
}

export function ChecksScreen() {
  const range = useRange()
  const account = useAccountFilter('Todas')
  const [postDated, setPostDated] = useState(false)
  const report = useModuleQuery<BankDocumentSummary[]>(`${BANK_API}/documents`, { kind: 'check', accountId: account.accountId, from: range.from, to: range.to }, range.ready)
  // By account and number, to see gaps in the checkbook.
  const rows = (report.data ?? []).filter((d) => !postDated || !!d.postDatedFor)
    .sort((a, b) => a.accountNumber.localeCompare(b.accountNumber) || a.number.length - b.number.length || a.number.localeCompare(b.number))
  const sum = addMoney(...rows.filter((d) => d.status === 'issued').map((d) => d.amount))
  const subtitle = [account.name, range.subtitle, postDated && 'solo posfechados'].filter(Boolean).join(' · ')
  return (
    <ReportShell title="Cheques emitidos" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length}
      exportDoc={rows.length ? () => checksDoc(rows, subtitle, sum) : null}
      filters={<>{account.field}{range.fields}<Checkbox label="Solo posfechados" checked={postDated} onChange={(e) => setPostDated(e.target.checked)} /></>}>
      <Table aria-label="Cheques emitidos">
        <thead><tr><Th className="w-24">Fecha</Th><Th className="w-32">Cuenta</Th><Th className="w-24">Cheque</Th><Th>A nombre de</Th><Th>Concepto</Th><Th className="w-28">Se cobra desde</Th><Th className="w-28 text-right">Monto</Th><Th className="w-24">Estado</Th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id} className={cx(d.status === 'voided' && 'text-gray-400')}>
              <Td>{formatDate(d.date)}</Td><Td className="font-mono text-xs">{d.accountNumber}</Td><Td className="font-mono text-xs">{d.number}</Td><Td>{d.payeeName ?? ''}</Td><Td>{d.concept}</Td>
              <Td>{formatDate(d.postDatedFor)}</Td><MoneyTd value={d.amount} showZero /><Td>{d.status === 'voided' ? 'Anulado' : ''}</Td>
            </tr>
          ))}
          <tr><Td colSpan={6} className="text-right font-semibold">Total vigente</Td><MoneyTd value={sum} bold showZero /><Td /></tr>
        </tbody>
      </Table>
    </ReportShell>
  )
}

export function CashFlowScreen() {
  const range = useRange()
  const account = useAccountFilter('Todas')
  const report = useModuleQuery<CashFlowRow[]>(`${REPORTS}/cash-flow`, { accountId: account.accountId, from: range.from, to: range.to }, range.ready)
  const rows = report.data ?? []
  const subtitle = [account.name, range.subtitle].filter(Boolean).join(' · ')
  return (
    <ReportShell title="Flujo de efectivo por cuenta" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length}
      exportDoc={rows.length ? () => cashFlowDoc(rows, subtitle) : null} filters={<>{account.field}{range.fields}</>}>
      <Table aria-label="Flujo de efectivo">
        <thead><tr><Th className="w-36">Cuenta</Th><Th>Nombre</Th><Th className="w-32 text-right">Entró</Th><Th className="w-32 text-right">Salió</Th><Th className="w-32 text-right">Neto</Th></tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.accountId}><Td className="font-mono text-xs">{r.accountCode}</Td><Td>{r.accountName}</Td><MoneyTd value={r.in} /><MoneyTd value={r.out} /><MoneyTd value={r.net} /></tr>)}
          <tr><Td colSpan={2} className="text-right font-semibold">Total</Td>{(['in', 'out', 'net'] as const).map((k) => <MoneyTd key={k} value={addMoney(...rows.map((r) => r[k]))} bold showZero />)}</tr>
        </tbody>
      </Table>
    </ReportShell>
  )
}
