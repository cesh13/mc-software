'use client'

import { type LargeCash, type ReportDoc } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { useWorkPeriod } from '@/lib/work-period'
import { lastDay } from '@/components/inventario/DocumentsScreen'
import { ReportShell } from '@/components/inventario/ReportShell'
import { PeriodInput } from '@/components/ui/date-input'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { AR } from './use-cobros'

// Customers whose cash payments of the month reach the amount in Configuración de cobros.
export function LargeCashScreen() {
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const range = { from: `${period}-01`, to: lastDay(period) }
  const report = useApi<LargeCash>(`${AR}/reports/large-cash`, range)
  const rows = report.data?.rows ?? []
  const min = formatMoney(report.data?.min)
  const subtitle = `Del ${formatDate(range.from)} al ${formatDate(range.to)}`
  const doc = (): ReportDoc => ({
    title: `Clientes con ${min} o más en efectivo`, subtitle,
    sections: [{ columns: [{ label: 'Cliente' }, { label: 'Recibos', kind: 'int' }, { label: 'Efectivo', kind: 'money' }], rows: rows.map((r) => ({ cells: [r.partyName, String(r.receipts), r.amount] })) }],
  })
  return (
    <ReportShell title="Cobros en efectivo" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length} emptyMessage={`Ningún cliente pagó ${min} o más en efectivo en el mes.`}
      exportDoc={can('ar.report.export') ? doc : undefined} filters={<Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>}>
      <Table aria-label="Cobros en efectivo" className="max-w-2xl">
        <thead><tr><Th>Cliente</Th><Th className="w-24 text-right">Recibos</Th><Th className="w-32 text-right">Efectivo</Th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.partyId}><Td>{r.partyName}</Td><Td className="text-right tabular-nums">{r.receipts}</Td><MoneyTd value={r.amount} /></tr>)}</tbody>
      </Table>
    </ReportShell>
  )
}
