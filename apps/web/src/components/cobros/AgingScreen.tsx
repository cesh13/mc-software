'use client'

import { useState } from 'react'
import { addMoney, AGING_BUCKETS, type ArAgingRow, type ReportDoc } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { todayIso } from '@/components/inventario/format'
import { ReportShell } from '@/components/inventario/ReportShell'
import { DateInput } from '@/components/ui/date-input'
import { Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { AR } from './use-cobros'

const BASES = { fecha: 'La fecha del documento', vencimiento: 'La fecha en que vence' }
type Base = keyof typeof BASES

// Antigüedad de saldos, in the seven columns of the legacy report.
export function AgingScreen() {
  const { can } = usePermissions()
  const [at, setAt] = useState(todayIso())
  const [base, setBase] = useState<Base>('fecha')
  const report = useApi<ArAgingRow[]>(`${AR}/reports/aging`, { at, base }, { enabled: !!at })
  const rows = report.data ?? []
  const heads = [...AGING_BUCKETS, 'A favor', 'Saldo']
  const cells = (r: ArAgingRow) => [...r.buckets, r.credits, r.total]
  const sums = heads.map((_, n) => addMoney('0.00', ...rows.map((r) => cells(r)[n]!)))
  const subtitle = `Al ${formatDate(at)}, días contados desde ${BASES[base].toLowerCase()}`
  const doc = (): ReportDoc => ({
    title: 'Antigüedad de saldos', subtitle,
    sections: [{
      columns: [{ label: 'Código', kind: 'code' }, { label: 'Cliente' }, ...heads.map((label) => ({ label, kind: 'money' as const, blankZero: true }))],
      rows: [...rows.map((r) => ({ cells: [r.code, r.name, ...cells(r)] })), { cells: [null, 'Total', ...sums], style: 'total' as const }],
    }],
  })
  return (
    <ReportShell title="Antigüedad de saldos" subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length} emptyMessage="Ningún cliente debe a esa fecha."
      exportDoc={can('ar.report.export') ? doc : undefined}
      filters={<><Field label="A la fecha"><DateInput value={at} onChange={setAt} /></Field><Field label="Contar los días desde"><Select value={base} onChange={(e) => setBase(e.target.value as Base)}>{Object.entries(BASES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field></>}>
      <Table aria-label="Antigüedad de saldos">
        <thead><tr><Th className="w-20">Código</Th><Th className="min-w-[11rem]">Cliente</Th>{heads.map((h) => <Th key={h} className="w-24 text-right">{h}</Th>)}</tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.partyId}><Td className="font-mono text-xs">{r.code}</Td><Td>{r.name}</Td>{cells(r).map((v, n) => <MoneyTd key={n} value={v} bold={n === heads.length - 1} />)}</tr>)}
          <tr><Td /><Td className="font-semibold">Total</Td>{sums.map((v, n) => <MoneyTd key={n} value={v} bold />)}</tr>
        </tbody>
      </Table>
    </ReportShell>
  )
}
