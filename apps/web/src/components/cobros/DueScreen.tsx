'use client'

import { useState } from 'react'
import { addMoney, type DueRow, type ReportDoc } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { todayIso } from '@/components/inventario/format'
import { ReportShell } from '@/components/inventario/ReportShell'
import { cx } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { AR } from './use-cobros'

// What to collect: overdue documents and the ones that fall due up to a day.
export function DueScreen() {
  const { can } = usePermissions()
  const [to, setTo] = useState(todayIso())
  const at = todayIso()
  const report = useApi<DueRow[]>(`${AR}/reports/due`, { at, to }, { enabled: !!to })
  const rows = report.data ?? []
  const total = addMoney('0.00', ...rows.map((r) => r.balance))
  const subtitle = `Que vencen hasta el ${formatDate(to)}`
  const doc = (): ReportDoc => ({
    title: 'Documentos vencidos y por vencer', subtitle,
    sections: [{
      columns: [{ label: 'Vence', kind: 'date' }, { label: 'Días de atraso', kind: 'int' }, { label: 'Cliente' }, { label: 'Documento', kind: 'code' }, { label: 'Fecha', kind: 'date' }, { label: 'Saldo', kind: 'money' }],
      rows: [...rows.map((r) => ({ cells: [r.dueDate, String(r.daysLate), r.partyName, r.number, r.date, r.balance] })), { cells: [null, null, 'Total', null, null, total], style: 'total' as const }],
    }],
  })
  return (
    <ReportShell title="Documentos vencidos y por vencer" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length} emptyMessage="No hay documentos que venzan hasta esa fecha."
      exportDoc={can('ar.report.export') ? doc : undefined} filters={<Field label="Vencen hasta"><DateInput value={to} onChange={setTo} /></Field>}>
      <Table aria-label="Documentos vencidos y por vencer">
        <thead><tr><Th className="w-24">Vence</Th><Th className="w-28 text-right">Días de atraso</Th><Th className="min-w-[11rem]">Cliente</Th><Th className="w-28">Documento</Th><Th className="w-24">Fecha</Th><Th className="w-28 text-right">Saldo</Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.documentId}><Td>{formatDate(r.dueDate)}</Td><Td className={cx('text-right tabular-nums', r.daysLate > 0 && 'text-red-700')}>{r.daysLate || ''}</Td><Td>{r.partyName}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{formatDate(r.date)}</Td><MoneyTd value={r.balance} /></tr>
          ))}
          <tr><Td colSpan={5} className="font-semibold">Total</Td><MoneyTd value={total} bold /></tr>
        </tbody>
      </Table>
    </ReportShell>
  )
}
