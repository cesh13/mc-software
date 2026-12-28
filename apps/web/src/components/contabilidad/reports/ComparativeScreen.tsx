'use client'

import { useState } from 'react'
import {
  addMonths, periodLabel, type BalanceSheetMode, type ComparativeAmounts, type ComparativeReport,
  type ComparativeReportKind, type ComparativeSection, type Period,
} from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ReportFrame, totalRowClass } from './ReportFrame'
import { CostCenterSelect, LevelSelect, indentStyle, usePeriodParam } from './params'
import { useReport } from './api'
import { comparativeDoc } from './export-docs-analysis'

const TITLES: Record<ComparativeReportKind, string> = {
  comprobacion: 'Balance de comprobación comparativo',
  general: 'Balance general comparativo',
  resultados: 'Estado de resultados comparativo',
}
type Side = ComparativeReport['current']
const sideLabel = (s: Side) => (s.from && s.from !== s.to ? `${periodLabel(s.from)} a ${periodLabel(s.to)}` : periodLabel(s.to))

// Balances comparativos: the same report for two months, with the difference.
export function ComparativeScreen() {
  const [period, setPeriod] = usePeriodParam()
  const [basePick, setBase] = useState<Period | null>(null)
  const [report, setReport] = useState<ComparativeReportKind>('comprobacion')
  const [saldos, setSaldos] = useState<BalanceSheetMode>('acumulado')
  const [costCenterId, setCostCenterId] = useState('')
  const [level, setLevel] = useState<number | null>(3)
  const basePeriod = basePick ?? addMonths(period, -12)
  const { data, isLoading, error } = useReport<ComparativeReport>('reports/comparative', {
    report, period, basePeriod,
    saldos: report === 'general' ? saldos : null,
    costCenterId: report === 'comprobacion' ? costCenterId : null,
  })

  const range = data ? `${sideLabel(data.current)} contra ${sideLabel(data.base)}` : ''

  return (
    <ReportFrame
      title={TITLES[report]}
      range={range}
      exportDoc={data ? () => comparativeDoc(data, TITLES[report], range, level) : null}
      loading={isLoading}
      error={error}
      empty={data && data.sections.every((s) => !s.rows.length) ? 'No hay saldos en ninguno de los dos períodos.' : null}
      params={
        <>
          <Field label="Reporte">
            <Select value={report} onChange={(e) => setReport(e.target.value as ComparativeReportKind)}>
              <option value="comprobacion">Balance de comprobación</option>
              <option value="general">Balance general</option>
              <option value="resultados">Estado de resultados</option>
            </Select>
          </Field>
          <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
          <Field label="Comparar con"><PeriodInput value={basePeriod} onChange={setBase} /></Field>
          {report === 'general' && (
            <Field label="Saldos">
              <Select value={saldos} onChange={(e) => setSaldos(e.target.value as BalanceSheetMode)}>
                <option value="acumulado">Acumulados</option>
                <option value="mensual">Mensuales</option>
              </Select>
            </Field>
          )}
          {report === 'comprobacion' && <CostCenterSelect value={costCenterId} onChange={setCostCenterId} />}
          <LevelSelect value={level} onChange={setLevel} />
          {report === 'resultados' && (
            <p className="w-full text-xs text-gray-500">Cada columna va desde el inicio de su ejercicio fiscal hasta el mes elegido.</p>
          )}
        </>
      }
    >
      {data && (
        <div className="space-y-4">
          {data.sections.map((s) => <Section key={s.title} section={s} data={data} level={level} />)}
          {data.summary.length > 0 && (
            <Table>
              <Head title="Resumen" data={data} />
              <tbody>
                {data.summary.map((l) => (
                  <tr key={l.label} className={l.label.startsWith('Total') || data.summary.length === 1 ? totalRowClass : undefined}>
                    <Td>{l.label}</Td>
                    <Amounts value={l} bold showZero />
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      )}
    </ReportFrame>
  )
}

function Head({ title, data }: { title: string; data: ComparativeReport }) {
  return (
    <thead>
      <tr>
        <Th>{title}</Th>
        <Th className="w-40 text-right">{sideLabel(data.current)}</Th>
        <Th className="w-40 text-right">{sideLabel(data.base)}</Th>
        <Th className="w-36 text-right">Variación</Th>
        <Th className="w-20 text-right">%</Th>
      </tr>
    </thead>
  )
}

function Amounts({ value, bold, showZero }: { value: ComparativeAmounts; bold?: boolean; showZero?: boolean }) {
  return (
    <>
      <MoneyTd value={value.current} bold={bold} showZero={showZero} />
      <MoneyTd value={value.base} bold={bold} showZero={showZero} />
      <MoneyTd value={value.change} bold={bold} showZero={showZero} />
      <Td className={cx('text-right tabular-nums', bold && 'font-semibold')} title={value.changePct === null ? 'Sin saldo con qué comparar' : undefined}>
        {value.changePct === null ? '—' : formatMoney(value.changePct)}
      </Td>
    </>
  )
}

function Section({ section, data, level }: { section: ComparativeSection; data: ComparativeReport; level: number | null }) {
  const rows = level === null ? section.rows : section.rows.filter((r) => r.level <= level)
  return (
    <Table>
      <Head title={section.title} data={data} />
      <tbody>
        {rows.map((r) => (
          <tr key={r.accountId} className={rowClass}>
            <Td className={cx(!r.isDetail && 'font-bold')} style={indentStyle(r.level)}>
              <span className="mr-2 font-mono text-xs text-gray-500">{r.code}</span>
              {r.name}
            </Td>
            <Amounts value={r} bold={!r.isDetail} />
          </tr>
        ))}
        {rows.length === 0 && <tr><Td colSpan={5} className="text-gray-500">Sin saldos.</Td></tr>}
        {section.total && (
          <tr className={totalRowClass}>
            <Td>Total {section.title.toLowerCase()}</Td>
            <Amounts value={section.total} bold showZero />
          </tr>
        )}
      </tbody>
    </Table>
  )
}
