'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { lastDayOfPeriod, periodLabel, type BalanceSheetMode, type CostCenterBalances } from '@accounting/shared'
import { cx } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { MonthPicker } from '@/components/ui/month-picker'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ReportFrame, totalRowClass } from './ReportFrame'
import { LevelSelect, indentStyle, usePeriodParam } from './params'
import { useReport } from './api'
import { costCenterDoc } from './export-docs-analysis'

// Saldos por centro de costo: accounts down, one column per center.
export function CostCenterBalancesScreen() {
  const router = useRouter()
  const [period, setPeriod] = usePeriodParam()
  const [saldos, setSaldos] = useState<BalanceSheetMode>('acumulado')
  const [level, setLevel] = useState<number | null>(null)
  const [only, setOnly] = useState('')
  const { data, isLoading, error } = useReport<CostCenterBalances>('reports/cost-center-balances', { period, saldos })

  const index = data ? data.centers.findIndex((c) => (c.id ?? 'none') === only) : -1
  const shown = data ? data.centers.map((_, i) => i).filter((i) => index < 0 || i === index) : []
  const rows = (data?.rows ?? []).filter(
    (r) => (level === null || r.level <= level) && (index < 0 || r.amounts[index] !== '0.00'),
  )
  const from = saldos === 'mensual' ? `${period}-01` : `${period.slice(0, 4)}-01-01`
  const openLedger = (accountId: string, centerId: string | null) =>
    router.push(
      `/contabilidad/reportes/mayor?accountId=${encodeURIComponent(accountId)}&from=${from}&to=${lastDayOfPeriod(period)}` +
        (centerId ? `&costCenterId=${encodeURIComponent(centerId)}` : ''),
    )

  const range = saldos === 'mensual' ? `Movimiento de ${periodLabel(period)}` : `Saldo acumulado a ${periodLabel(period)}`

  return (
    <ReportFrame
      title="Saldos por centro de costo"
      range={range}
      exportDoc={data ? () => costCenterDoc(data, 'Saldos por centro de costo', range, rows, shown) : null}
      loading={isLoading}
      error={error}
      empty={data && data.centers.length === 0 ? 'No hay movimientos con centro de costo hasta este mes.' : null}
      params={
        <>
          <MonthPicker value={period} onChange={setPeriod} />
          <Field label="Saldos">
            <Select value={saldos} onChange={(e) => setSaldos(e.target.value as BalanceSheetMode)}>
              <option value="acumulado">Acumulados</option>
              <option value="mensual">Mensuales</option>
            </Select>
          </Field>
          <Field label="Centro de costo">
            <Select value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="">Todos</option>
              {data?.centers.map((c) => <option key={c.id ?? 'none'} value={c.id ?? 'none'}>{c.code} - {c.name}</option>)}
            </Select>
          </Field>
          <LevelSelect value={level} onChange={setLevel} />
        </>
      }
    >
      {data && (
        <div className="space-y-3">
          {data.centers.some((c) => c.id === null) && (
            <Alert kind="warning">Hay movimientos sin centro de costo en cuentas que lo exigen; están en la columna “Sin centro de costo”.</Alert>
          )}
          <Table>
            <thead>
              <tr>
                <Th>Cuenta</Th>
                {shown.map((i) => (
                  <Th key={i} className="min-w-[7rem] text-right" title={data.centers[i].name}>
                    {data.centers[i].code}
                    <span className="block max-w-[10rem] truncate text-[10px] font-normal normal-case">{data.centers[i].name}</span>
                  </Th>
                ))}
                {index < 0 && <Th className="text-right">Total</Th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.accountId} className={cx(rowClass, 'cursor-pointer')} title="Ver libro mayor" tabIndex={0}
                  onClick={() => openLedger(r.accountId, index < 0 ? null : data.centers[index].id)}
                  onKeyDown={(e) => e.key === 'Enter' && openLedger(r.accountId, index < 0 ? null : data.centers[index].id)}
                >
                  <Td className={cx(!r.isDetail && 'font-bold')} style={indentStyle(r.level)}>
                    <span className="mr-2 font-mono text-xs text-gray-500">{r.code}</span>{r.name}
                  </Td>
                  {shown.map((i) => <MoneyTd key={i} value={r.amounts[i]} bold={!r.isDetail} />)}
                  {index < 0 && <MoneyTd value={r.total} bold />}
                </tr>
              ))}
              <tr className={totalRowClass}>
                <Td>Ingresos menos gastos</Td>
                {shown.map((i) => <MoneyTd key={i} value={data.results[i]} bold showZero />)}
                {index < 0 && <MoneyTd value={data.totalResult} bold showZero />}
              </tr>
            </tbody>
          </Table>
          <p className="text-xs text-gray-500">
            Solo incluye los movimientos que llevan centro de costo; por eso el total de una cuenta de mayor puede ser menor que en el balance de comprobación.
          </p>
        </div>
      )}
    </ReportFrame>
  )
}
