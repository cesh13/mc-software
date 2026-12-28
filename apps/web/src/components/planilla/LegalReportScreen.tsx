'use client'

import type { LegalSummary, ReportDoc } from '@accounting/shared'
import { PENSION_LABELS, periodLabel } from '@accounting/shared'
import { useState } from 'react'
import { useWorkPeriod } from '@/lib/work-period'
import { ReportShell } from '@/components/inventario/ReportShell'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { LandscapePage } from './LandscapePage'
import { usePay, useSeesSalaries } from './use-payroll'

const COLUMNS: { key: keyof LegalSummary['totals']; label: string }[] = [
  { key: 'gross', label: 'Ingresos' }, { key: 'isss', label: 'ISSS' }, { key: 'afp', label: 'AFP' }, { key: 'taxBase', label: 'Base de renta' },
  { key: 'renta', label: 'Renta' }, { key: 'net', label: 'Líquido' }, { key: 'isssEmployer', label: 'ISSS patronal' },
  { key: 'afpEmployer', label: 'AFP patronal' }, { key: 'incaf', label: 'INCAF' },
]
const TITLE = 'Descuentos de ley'

const legalDoc = (d: LegalSummary, subtitle: string): ReportDoc => ({
  title: TITLE, subtitle,
  sections: [{
    columns: [{ label: 'Código', kind: 'code' }, { label: 'Empleado' }, { label: 'AFP' }, ...COLUMNS.map((c) => ({ label: c.label, kind: 'money' as const, blankZero: true }))],
    rows: [
      ...d.rows.map((r) => ({ cells: [r.code, r.name, PENSION_LABELS[r.pension], ...COLUMNS.map((c) => r[c.key])] })),
      { cells: ['Total', null, null, ...COLUMNS.map((c) => d.totals[c.key])], style: 'total' as const },
    ],
  }],
})

// What was withheld and what the employer pays, from closed payrolls.
export function LegalReportScreen() {
  const sees = useSeesSalaries()
  const [period, setPeriod] = useWorkPeriod()
  const [fromChoice, setFrom] = useState<string | null>(null)
  const from = fromChoice ?? period
  const valid = from <= period
  const report = usePay<LegalSummary>('/reports/legal', { from, to: period }, sees && valid)
  const subtitle = from === period ? periodLabel(period) : `${periodLabel(from)} a ${periodLabel(period)}`
  const d = report.data
  if (!sees) return <Alert kind="info">Este reporte muestra sueldos. Pida el permiso para ver sueldos a quien administra los usuarios.</Alert>
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={valid ? report.error : null} empty={!d?.rows.length}
      emptyMessage={valid ? 'No hay planillas cerradas en esos meses.' : 'El mes inicial no puede ser posterior al final.'}
      exportDoc={d ? () => legalDoc(d, subtitle) : null}
      filters={<><Field label="Desde el mes"><PeriodInput value={from} onChange={setFrom} /></Field><Field label="Hasta el mes"><PeriodInput value={period} onChange={setPeriod} /></Field></>}
    >
      <LandscapePage />
      {d && (
        <Table aria-label={TITLE} className="print:text-[10px]">
          <thead><tr><Th className="w-20">Código</Th><Th>Empleado</Th>{COLUMNS.map((c) => <Th key={c.key} className="text-right">{c.label}</Th>)}</tr></thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r.employeeId} className="print:break-inside-avoid">
                <Td className="font-mono text-xs">{r.code}</Td><Td>{r.name}<span className="text-xs text-gray-500"> · {PENSION_LABELS[r.pension]}</span></Td>
                {COLUMNS.map((c) => <MoneyTd key={c.key} value={r[c.key]} />)}
              </tr>
            ))}
            <tr className="border-t-2 border-gray-300 bg-gray-50"><Td colSpan={2} className="font-semibold">Total</Td>{COLUMNS.map((c) => <MoneyTd key={c.key} value={d.totals[c.key]} bold />)}</tr>
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}
