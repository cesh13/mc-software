'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  addMonths, isPeriod, periodLabel,
  type IncomeStatement, type Period, type ReportDoc, type StatementReport, type StatementView,
} from '@accounting/shared'
import { useWorkPeriod } from '@/lib/work-period'
import { usePermissions } from '@/lib/permissions'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { MonthPicker } from '@/components/ui/month-picker'
import { MoneyTd, Table, Td } from '@/components/ui/table'
import { TemplateStatement } from '../statements/TemplateStatement'
import { useStatementTemplates } from '../statements/use-statements'
import { ReportFrame, totalRowClass } from './ReportFrame'
import { LevelSelect } from './params'
import { StatementTable } from './StatementTable'
import { useFiscalYearOf, useReport } from './api'
import { incomeStatementDoc } from './export-docs'
import { statementDoc } from './export-docs-analysis'

const TITLE = 'Estado de resultados'

// Estado de resultados from/to month (default: fiscal-year start to the working
// month), by catalog or with one of the company's formats.
export function IncomeStatementScreen() {
  const [work] = useWorkPeriod()
  const { can } = usePermissions()
  const fiscalYear = useFiscalYearOf(work)
  const templates = useStatementTemplates()
  const [fromPick, setFrom] = useState<Period | null>(null)
  const [toPick, setTo] = useState<Period | null>(null)
  const [level, setLevel] = useState<number | null>(null)
  const [format, setFormat] = useState('')
  const [view, setView] = useState<StatementView>('total')
  const [detail, setDetail] = useState(false)
  const from = fromPick ?? fiscalYear.data?.startPeriod ?? null
  const to = toPick ?? work
  const valid = isPeriod(from) && isPeriod(to) && from <= to
  const byCatalog = useReport<IncomeStatement>('reports/income-statement', { from, to }, valid && !format)
  const byFormat = useReport<StatementReport>('reports/statement', {
    templateId: format, from, to, view,
    ...(view === 'comparativo' && valid ? { baseFrom: addMonths(from, -12), baseTo: addMonths(to, -12) } : {}),
  }, valid && !!format)
  const query = format ? byFormat : byCatalog
  const range = isPeriod(from) ? `De ${periodLabel(from)} a ${periodLabel(to)}` : ''
  const title = format && byFormat.data ? byFormat.data.template.name : TITLE

  let exportDoc: (() => ReportDoc) | null = null
  if (valid && !format && byCatalog.data) exportDoc = () => incomeStatementDoc(byCatalog.data!, TITLE, range, level)
  if (valid && format && byFormat.data) exportDoc = () => statementDoc(byFormat.data!, title, range, detail)

  return (
    <ReportFrame
      title={title}
      range={range}
      exportDoc={exportDoc}
      loading={query.isLoading || (!from && fiscalYear.isLoading)}
      error={query.error ?? (from ? null : fiscalYear.error)}
      params={
        <>
          <Month label="Desde">{from ? <MonthPicker value={from} onChange={setFrom} /> : <span className="text-sm text-gray-500">…</span>}</Month>
          <Month label="Hasta"><MonthPicker value={to} onChange={setTo} /></Month>
          {!!templates.data?.length && (
            <Field label="Formato">
              <Select value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="">Por catálogo</option>
                {templates.data.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
          )}
          {!format && <LevelSelect value={level} onChange={setLevel} />}
          {format && (
            <>
              <Field label="Columnas">
                <Select value={view} onChange={(e) => setView(e.target.value as StatementView)}>
                  <option value="total">Solo el período</option>
                  <option value="mensual">Mes por mes</option>
                  <option value="comparativo">Contra el año anterior</option>
                </Select>
              </Field>
              <Checkbox label="Ver cuentas" checked={detail} onChange={(e) => setDetail(e.target.checked)} />
            </>
          )}
          {can('gl.statement.manage') && (
            <Link className="pb-1.5 text-sm text-blue-700 underline" href="/contabilidad/reportes/formatos-resultados">Definir formatos</Link>
          )}
        </>
      }
    >
      {!valid && from && <p className="py-6 text-sm text-gray-500">El mes inicial es posterior al final.</p>}
      {valid && format && byFormat.data && <TemplateStatement data={byFormat.data} detail={detail} />}
      {valid && !format && byCatalog.data && <CatalogStatement data={byCatalog.data} level={level} />}
    </ReportFrame>
  )
}

function Month({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</span>
      {children}
    </div>
  )
}

function CatalogStatement({ data, level }: { data: IncomeStatement; level: number | null }) {
  return (
    <div className="max-w-3xl space-y-4">
      <StatementTable title="Ingresos" rows={data.ingresos.rows} level={level} total={data.ingresos.total} />
      <StatementTable title="Gastos" rows={data.gastos.rows} level={level} total={data.gastos.total} />
      <Table>
        <tbody>
          <tr className={totalRowClass}>
            <Td>Utilidad o pérdida del período</Td>
            <MoneyTd value={data.netResult} bold showZero />
          </tr>
        </tbody>
      </Table>
    </div>
  )
}
