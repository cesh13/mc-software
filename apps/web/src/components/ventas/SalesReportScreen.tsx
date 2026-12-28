'use client'

import { useState } from 'react'
import { addMoney, type ReportDoc, type SaleReportRow } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { ReportShell } from '@/components/inventario/ReportShell'
import { DateRange, monthRange, validRange } from '@/components/ui/date-range'
import { Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { SALES, useSalespeople } from './use-sales'

const GROUPS = { documento: 'Tipo de documento', dia: 'Día', cliente: 'Cliente', vendedor: 'Vendedor', producto: 'Producto' }
type Group = keyof typeof GROUPS

function totals(rows: SaleReportRow[]) {
  const sum = (k: 'taxable' | 'exempt' | 'vat' | 'total') => addMoney(...rows.map((r) => r[k]))
  const cost = rows[0]?.cost === undefined ? {} : { cost: addMoney(...rows.map((r) => r.cost!)), profit: addMoney(...rows.map((r) => r.profit!)) }
  return { taxable: sum('taxable'), exempt: sum('exempt'), vat: sum('vat'), total: sum('total'), ...cost } as Pick<SaleReportRow, 'taxable' | 'exempt' | 'vat' | 'total' | 'cost' | 'profit'>
}

// Ventas por documento, día, cliente, vendedor o producto. Las notas de crédito restan.
export function SalesReportScreen() {
  const { can } = usePermissions()
  const [range, setRange] = useState(monthRange)
  const [group, setGroup] = useState<Group>('cliente')
  const people = useSalespeople(true)
  const report = useApi<SaleReportRow[]>(`${SALES}/reports/sales`, { ...range, group }, { enabled: validRange(range) })
  const label = (r: SaleReportRow) => (group === 'dia' ? formatDate(r.key) : group === 'vendedor' ? people.data?.find((p) => p.id === r.key)?.name ?? 'Sin vendedor' : r.label)
  const rows = report.data ?? []
  const withCost = rows[0]?.cost !== undefined
  const sum = totals(rows)
  const title = `Ventas por ${GROUPS[group].toLowerCase()}`
  const subtitle = `Del ${formatDate(range.from)} al ${formatDate(range.to)}`
  const cells = (r: typeof sum) => [r.taxable, r.exempt, r.vat, r.total, ...(withCost ? [r.cost!, r.profit!] : [])]
  const doc = (): ReportDoc => ({
    title, subtitle,
    sections: [{
      columns: [{ label: GROUPS[group] }, { label: 'Documentos', kind: 'int' }, ...['Gravado', 'Exento', 'IVA', 'Total', ...(withCost ? ['Costo', 'Utilidad'] : [])].map((x) => ({ label: x, kind: 'money' as const }))],
      rows: [...rows.map((r) => ({ cells: [label(r), String(r.count), ...cells(r)] })), { cells: ['Total', null, ...cells(sum)], style: 'total' as const }],
    }],
  })
  return (
    <ReportShell title="Reporte de ventas" subtitle={`${title}. ${subtitle}`} loading={report.isLoading} error={report.error} empty={!!report.data && !rows.length}
      exportDoc={can('sal.report.export') ? doc : undefined}
      filters={<><DateRange value={range} onChange={setRange} /><Field label="Agrupar por"><Select value={group} onChange={(e) => setGroup(e.target.value as Group)}>{Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field></>}>
      <Table aria-label={title}>
        <thead><tr><Th>{GROUPS[group]}</Th><Th className="w-24 text-right">{group === 'producto' ? 'Líneas' : 'Documentos'}</Th>{['Gravado', 'Exento', 'IVA', 'Total', ...(withCost ? ['Costo', 'Utilidad'] : [])].map((x) => <Th key={x} className="w-28 text-right">{x}</Th>)}</tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.key}><Td>{label(r)}</Td><Td className="text-right tabular-nums">{r.count}</Td>{cells(r).map((v, n) => <MoneyTd key={n} value={v} />)}</tr>)}
          <tr><Td className="font-semibold">Total</Td><Td />{cells(sum).map((v, n) => <MoneyTd key={n} value={v} bold showZero />)}</tr>
        </tbody>
      </Table>
    </ReportShell>
  )
}
