'use client'

import { useState } from 'react'
import { MONTH_NAMES, ZERO, addMoney, type IncomeCode, type IncomeReportRow } from '@accounting/shared'
import { Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ReportShell } from '@/components/inventario/ReportShell'
import { incomeDoc } from './export-docs'
import { useTaxQuery } from './use-tax'

const TITLE = 'Renta retenida por año'

export function IncomeYearScreen() {
  const now = new Date().getFullYear()
  const [year, setYear] = useState(String(now))
  const q = useTaxQuery<IncomeReportRow[]>('/income/by-person', { year })
  const codes = useTaxQuery<IncomeCode[]>('/income/codes')
  const rows = q.data ?? []
  const codeName = (c: string | null) => (c ? [c, codes.data?.find((x) => x.code === c)?.name].filter(Boolean).join(' - ') : 'Sin código')
  return (
    <ReportShell title={TITLE} subtitle={`Año ${year}`} loading={q.isLoading} error={q.error} empty={!rows.length} emptyMessage="No hay renta retenida en el año."
      exportDoc={() => incomeDoc(rows, codeName, TITLE, `Año ${year}`)}
      filters={(
        <Field label="Año">
          <Select value={year} onChange={(e) => setYear(e.target.value)}>{Array.from({ length: 8 }, (_, k) => <option key={k}>{now - k}</option>)}</Select>
        </Field>
      )}>
      <Table aria-label={TITLE} className="text-xs">
        <thead>
          <tr>
            <Th>Nombre</Th><Th>NIT o DUI</Th><Th>Código de ingreso</Th><Th className="text-right">Monto sujeto</Th><Th className="text-right">Retenido</Th>
            {MONTH_NAMES.map((m) => <Th key={m} className="text-right">{m.slice(0, 3)}</Th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={rowClass}>
              <Td>{r.name}</Td><Td className="font-mono">{r.nit ?? r.dui}</Td><Td>{codeName(r.incomeCode)}</Td>
              <MoneyTd value={r.base} showZero /><MoneyTd value={r.withheld} bold showZero />
              {r.monthsWithheld.map((v, n) => <MoneyTd key={n} value={v} />)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-gray-100">
            <Td colSpan={3} className="text-right font-semibold">Total</Td>
            <MoneyTd value={addMoney(ZERO, ...rows.map((r) => r.base))} bold showZero /><MoneyTd value={addMoney(ZERO, ...rows.map((r) => r.withheld))} bold showZero />
            {MONTH_NAMES.map((m, n) => <MoneyTd key={m} value={addMoney(ZERO, ...rows.map((r) => r.monthsWithheld[n]!))} />)}
          </tr>
        </tfoot>
      </Table>
    </ReportShell>
  )
}
