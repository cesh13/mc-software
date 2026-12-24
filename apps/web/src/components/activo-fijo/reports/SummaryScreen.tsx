'use client'

import { Fragment, useState } from 'react'
import type { FaTotals } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { ReportShell } from '@/components/inventario/ReportShell'
import { todayIso } from '@/components/inventario/format'
import { cx } from '@/components/ui/button'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { summaryDoc } from '../export-docs'
import { yearsText } from '../format'
import { RegisterFilters, useRegister, type RegisterFilter } from './RegisterFilters'

const TITLE = 'Cuadro de activo fijo'

function TotalRow({ label, t, strong }: { label: string; t: FaTotals; strong?: boolean }) {
  return (
    <tr className={cx(strong && 'bg-gray-100')}>
      <Td colSpan={3} className="text-right font-semibold">{label} ({t.count})</Td>
      <MoneyTd value={t.cost} bold showZero /><MoneyTd value={t.salvage} bold showZero /><MoneyTd value={t.depreciable} bold showZero />
      <Td /><MoneyTd value={t.accumulated} bold showZero /><MoneyTd value={t.bookValue} bold showZero />
    </tr>
  )
}

// Cost, accumulated depreciation and book value of every asset at a date.
export function SummaryScreen() {
  const [f, setF] = useState<RegisterFilter>({ at: todayIso(), groupBy: 'area', categoryId: '', locationId: '', custodianId: '', type: '', status: '' })
  const report = useRegister(f)
  const r = report.data
  const subtitle = `Al ${formatDate(f.at)}`
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!r || !r.groups.length}
      exportDoc={r ? () => summaryDoc(r, TITLE, subtitle) : null} filters={<RegisterFilters f={f} onChange={setF} />}
    >
      {r && (
        <Table aria-label={TITLE}>
          <thead>
            <tr>
              <Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-24">Compra</Th><Th className="text-right">Valor de compra</Th>
              <Th className="text-right">Residual</Th><Th className="text-right">A depreciar</Th><Th className="text-right">Vida útil (años)</Th>
              <Th className="text-right">Depre. acumulada</Th><Th className="text-right">Valor en libros</Th>
            </tr>
          </thead>
          <tbody>
            {r.groups.map((g) => (
              <Fragment key={g.key}>
                <tr><Td colSpan={9} className="bg-gray-50 font-semibold">{g.label}</Td></tr>
                {g.rows.map((x) => (
                  <tr key={x.assetId}>
                    <Td className="font-mono text-xs">{x.code}</Td><Td>{x.name}</Td><Td>{formatDate(x.acquisitionDate)}</Td>
                    <MoneyTd value={x.cost} showZero /><MoneyTd value={x.salvage} showZero /><MoneyTd value={x.depreciable} showZero />
                    <Td className="text-right tabular-nums">{x.isDepreciable ? yearsText(x.lifeMonths) : <span className="text-xs text-gray-500">No se deprecia</span>}</Td>
                    <MoneyTd value={x.accumulated} showZero /><MoneyTd value={x.bookValue} showZero />
                  </tr>
                ))}
                <TotalRow label={`Total ${g.label}`} t={g.totals} />
              </Fragment>
            ))}
            <TotalRow label="Total general" t={r.totals} strong />
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}
