'use client'

import { useState } from 'react'
import { addMoney, type ArStatement, type ReportDoc } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { ReportShell } from '@/components/inventario/ReportShell'
import { CustomerPicker, noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { DateRange, monthRange, validRange } from '@/components/ui/date-range'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { AR } from './use-cobros'

// Estado de cuenta: what the customer bought and paid, with a running balance.
export function StatementScreen() {
  const { can } = usePermissions()
  const [customer, setCustomer] = useState<SupplierValue>(noSupplier)
  const [range, setRange] = useState(() => ({ ...monthRange(), from: `${new Date().getFullYear()}-01-01` }))
  const party = customer.party
  const report = useApi<ArStatement>(`${AR}/reports/statement`, { ...range, partyId: party?.id }, { enabled: !!party && validRange(range) })
  const s = party ? report.data : undefined
  const subtitle = party ? `${party.code} - ${party.name}. Del ${formatDate(range.from)} al ${formatDate(range.to)}` : 'Elija el cliente'
  const [debit, credit] = (['debit', 'credit'] as const).map((k) => addMoney('0.00', ...(s?.rows ?? []).map((r) => r[k])))
  const doc = (): ReportDoc => ({
    title: 'Estado de cuenta', subtitle,
    sections: [{
      columns: [{ label: 'Fecha', kind: 'date' }, { label: 'Movimiento' }, { label: 'Número', kind: 'code' }, { label: 'Concepto' }, { label: 'Cargos', kind: 'money', blankZero: true }, { label: 'Abonos', kind: 'money', blankZero: true }, { label: 'Saldo', kind: 'money' }],
      rows: [
        { cells: [null, 'Saldo anterior', null, null, null, null, s!.opening], style: 'total' },
        ...s!.rows.map((r) => ({ cells: [r.date, r.kind, r.number, r.concept, r.debit, r.credit, r.balance] })),
        { cells: [null, 'Saldo final', null, null, debit!, credit!, s!.closing], style: 'total' },
      ],
    }],
  })
  return (
    <ReportShell title="Estado de cuenta" subtitle={subtitle} loading={report.isLoading && !!party} error={report.error} empty={!s}
      emptyMessage={party ? 'Indique las fechas del reporte.' : 'Elija el cliente para ver su estado de cuenta.'} exportDoc={can('ar.report.export') ? doc : undefined}
      filters={<><Field label="Cliente" className="w-80"><CustomerPicker autoFocus value={customer} onChange={setCustomer} /></Field><DateRange value={range} onChange={setRange} /></>}>
      {s && (
        <>
          <Table aria-label="Estado de cuenta">
            <thead><tr><Th className="w-24">Fecha</Th><Th className="w-48">Movimiento</Th><Th className="w-28">Número</Th><Th>Concepto</Th><Th className="w-28 text-right">Cargos</Th><Th className="w-28 text-right">Abonos</Th><Th className="w-28 text-right">Saldo</Th></tr></thead>
            <tbody>
              <tr><Td colSpan={6} className="font-semibold">Saldo anterior</Td><MoneyTd value={s.opening} bold showZero /></tr>
              {s.rows.map((r, n) => (
                <tr key={n}><Td>{formatDate(r.date)}</Td><Td>{r.kind}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{r.concept}</Td><MoneyTd value={r.debit} /><MoneyTd value={r.credit} /><MoneyTd value={r.balance} showZero /></tr>
              ))}
              <tr><Td colSpan={4} className="font-semibold">Saldo final</Td><MoneyTd value={debit} bold /><MoneyTd value={credit} bold /><MoneyTd value={s.closing} bold showZero /></tr>
            </tbody>
          </Table>
          {s.postdated !== '0.00' && <p className="mt-2 text-sm">El saldo ya descuenta {formatMoney(s.postdated)} en cheques que todavía no se pueden cobrar.</p>}
        </>
      )}
    </ReportShell>
  )
}
