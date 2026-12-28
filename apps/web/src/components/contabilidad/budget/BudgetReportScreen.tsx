'use client'

import { useState } from 'react'
import {
  ACCOUNT_TYPE_LABELS, isPeriod, periodLabel, type AccountType, type BudgetAmounts, type BudgetReport, type Period,
} from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { useWorkPeriod } from '@/lib/work-period'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert } from '@/components/ui/feedback'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { useFiscalYearOf, useReport } from '../reports/api'
import { budgetReportDoc } from '../reports/export-docs-analysis'
import { CostCenterSelect, LevelSelect, indentStyle } from '../reports/params'
import { ReportFrame, totalRowClass } from '../reports/ReportFrame'

// Presupuesto contra lo real, by account or by agrupación.
export function BudgetReportScreen() {
  const [work] = useWorkPeriod()
  const [toPick, setTo] = useState<Period | null>(null)
  const [fromPick, setFrom] = useState<Period | null>(null)
  const to = toPick ?? work
  const fiscalYear = useFiscalYearOf(to)
  const from = fromPick ?? fiscalYear.data?.startPeriod ?? null
  const [view, setView] = useState<'cuentas' | 'agrupaciones'>('cuentas')
  const [level, setLevel] = useState<number | null>(null)
  const [costCenterId, setCostCenterId] = useState('')
  const [onlyBudgeted, setOnlyBudgeted] = useState(false)
  const { data, isLoading, error } = useReport<BudgetReport>('reports/budget', { from, to, costCenterId }, isPeriod(from))
  const keep = (r: BudgetAmounts) => !onlyBudgeted || r.annual !== '0.00'
  const noBudget = data && data.sections.every((s) => s.rows.every((r) => r.annual === '0.00'))

  const range = from ? `De ${periodLabel(from)} a ${periodLabel(to)}` : ''

  return (
    <ReportFrame
      title="Presupuesto contra real"
      range={range}
      exportDoc={data ? () => budgetReportDoc(data, 'Presupuesto contra real', range, { byGroup: view === 'agrupaciones', level, onlyBudgeted }) : null}
      loading={isLoading || fiscalYear.isLoading}
      error={error ?? fiscalYear.error}
      params={
        <>
          <Field label="Desde">{from ? <PeriodInput value={from} onChange={setFrom} /> : <span>…</span>}</Field>
          <Field label="Hasta"><PeriodInput value={to} onChange={setTo} /></Field>
          <Field label="Ver por">
            <Select value={view} onChange={(e) => setView(e.target.value as typeof view)}>
              <option value="cuentas">Cuentas</option>
              <option value="agrupaciones">Agrupaciones de presupuesto</option>
            </Select>
          </Field>
          <CostCenterSelect value={costCenterId} onChange={setCostCenterId} />
          {view === 'cuentas' && <LevelSelect value={level} onChange={setLevel} />}
          <Checkbox label="Solo con presupuesto" checked={onlyBudgeted} onChange={(e) => setOnlyBudgeted(e.target.checked)} />
        </>
      }
    >
      {data && (
        <div className="space-y-4">
          {noBudget && <Alert kind="info">{data.fiscalYear.name} no tiene presupuesto{costCenterId ? ' para este centro de costo' : ''}; se captura en Contabilidad › Presupuesto.</Alert>}
          {data.ignoredParents.length > 0 && (
            <Alert kind="warning">
              No se suma el presupuesto propio de {data.ignoredParents.join(', ')}: son cuentas de mayor y sus sub-cuentas ya tienen presupuesto.
            </Alert>
          )}
          {view === 'agrupaciones' ? (
            <Table>
              <Head title="Agrupación" />
              <tbody>
                {data.groups.filter(keep).map((g) => (
                  <tr key={`${g.code}-${g.type}`} className={rowClass}>
                    <Td><span className="mr-2 font-mono text-xs text-gray-500">{g.code}</span>{g.name} <span className="text-xs text-gray-500">({ACCOUNT_TYPE_LABELS[g.type]})</span></Td>
                    <Amounts value={g} type={g.type} />
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            data.sections.map((s) => (
              <Table key={s.type}>
                <Head title={ACCOUNT_TYPE_LABELS[s.type]} />
                <tbody>
                  {s.rows.filter((r) => keep(r) && (level === null || r.level <= level)).map((r) => (
                    <tr key={r.accountId} className={rowClass}>
                      <Td className={cx(!r.isDetail && 'font-bold')} style={indentStyle(r.level)}>
                        <span className="mr-2 font-mono text-xs text-gray-500">{r.code}</span>{r.name}
                      </Td>
                      <Amounts value={r} type={s.type} bold={!r.isDetail} />
                    </tr>
                  ))}
                  <tr className={totalRowClass}>
                    <Td>Total {ACCOUNT_TYPE_LABELS[s.type].toLowerCase()}</Td>
                    <Amounts value={s.total} type={s.type} bold />
                  </tr>
                </tbody>
              </Table>
            ))
          )}
          <Table>
            <Head title="Resultado" />
            <tbody>
              <tr className={totalRowClass}>
                <Td>Ingresos menos gastos</Td>
                <Amounts value={data.result} type="ingresos" bold />
              </tr>
            </tbody>
          </Table>
          <p className="text-xs text-gray-500">
            Variación = real menos presupuesto. En rojo: se gastó más, o se ingresó menos, de lo presupuestado. La partida de cierre anual no se incluye.
          </p>
        </div>
      )}
    </ReportFrame>
  )
}

function Head({ title }: { title: string }) {
  return (
    <thead>
      <tr>
        <Th>{title}</Th>
        <Th className="w-36 text-right">Presupuesto</Th>
        <Th className="w-36 text-right">Real</Th>
        <Th className="w-36 text-right">Variación</Th>
        <Th className="w-24 text-right">Ejecutado</Th>
        <Th className="w-36 text-right">Presup. del año</Th>
      </tr>
    </thead>
  )
}

// Red only when the difference is unfavorable, whatever its sign.
function Amounts({ value, type, bold }: { value: BudgetAmounts; type: AccountType; bold?: boolean }) {
  const under = value.variance.startsWith('-')
  const bad = value.variance !== '0.00' && (type === 'ingresos' ? under : type === 'gastos' && !under)
  return (
    <>
      <MoneyTd value={value.budget} bold={bold} />
      <MoneyTd value={value.actual} bold={bold} />
      <Td className={cx('whitespace-nowrap text-right tabular-nums', bold && 'font-semibold', bad && 'text-red-700')}>
        {formatMoney(value.variance, { blankZero: true })}
      </Td>
      <Td className={cx('text-right tabular-nums', bold && 'font-semibold')} title={value.executedPct === null ? 'Sin presupuesto' : undefined}>
        {value.executedPct === null ? '—' : `${formatMoney(value.executedPct)} %`}
      </Td>
      <MoneyTd value={value.annual} bold={bold} />
    </>
  )
}
