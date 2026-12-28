'use client'

import { useState } from 'react'
import { periodLabel, type FaDepreciationReport } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { useWorkPeriod } from '@/lib/work-period'
import { ReportShell } from '@/components/inventario/ReportShell'
import { PeriodInput } from '@/components/ui/date-input'
import { Field, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { depreciationDoc } from '../export-docs'
import { useFaReport } from '../use-fixed-assets'
import { byAsset } from './by-asset'
import { CatalogFilter } from './RegisterFilters'

const TITLE = 'Listado de depreciaciones'

export function DepreciationsScreen() {
  const [work] = useWorkPeriod()
  const [from, setFrom] = useState(`${work.slice(0, 4)}-01`)
  const [to, setTo] = useState(work)
  const [detail, setDetail] = useState('detallado')
  const [categoryId, setCategoryId] = useState('')
  const [locationId, setLocationId] = useState('')
  const report = useFaReport<FaDepreciationReport>('depreciation', { from, to, categoryId: categoryId || undefined, locationId: locationId || undefined })
  const r = report.data
  const subtitle = from === to ? periodLabel(from) : `De ${periodLabel(from)} a ${periodLabel(to)}`
  const mono = 'font-mono text-xs'
  const total = (span: number) => r && <tr className="bg-gray-100"><Td colSpan={span} className="text-right font-semibold">Total general</Td><MoneyTd value={r.total} bold showZero /></tr>
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!r || !r.rows.length}
      emptyMessage="No hay depreciaciones en los meses elegidos."
      exportDoc={r ? () => depreciationDoc(r, TITLE, subtitle, detail === 'detallado') : null}
      filters={
        <>
          <Field label="Desde"><PeriodInput value={from} onChange={setFrom} /></Field>
          <Field label="Hasta"><PeriodInput value={to} onChange={setTo} /></Field>
          <Field label="Presentación">
            <Select value={detail} onChange={(e) => setDetail(e.target.value)}>
              <option value="detallado">Detallado, por mes</option><option value="resumido">Resumido, por activo</option>
            </Select>
          </Field>
          <CatalogFilter catalog="categories" label="Clasificación" value={categoryId} onChange={setCategoryId} />
          <CatalogFilter catalog="locations" label="Área o ubicación" value={locationId} onChange={setLocationId} />
        </>
      }
    >
      {r && detail === 'detallado' && (
        <Table aria-label={TITLE}>
          <thead>
            <tr>
              <Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-28">Fecha</Th><Th className="w-28">Partida</Th>
              <Th className="w-32">Cuenta de cargo</Th><Th className="w-32">Cuenta de abono</Th><Th className="w-28 text-right">Valor</Th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={`${x.assetId}-${x.period}`}>
                <Td className={mono}>{x.assetCode}</Td><Td>{x.assetName}</Td><Td>{formatDate(x.date)}</Td><Td className={mono}>{x.entryLabel ?? ''}</Td>
                <Td className={mono}>{x.expenseAccountCode ?? ''}</Td><Td className={mono}>{x.accumAccountCode ?? ''}</Td><MoneyTd value={x.amount} showZero />
              </tr>
            ))}
            {total(6)}
          </tbody>
        </Table>
      )}
      {r && detail === 'resumido' && (
        <Table aria-label={TITLE}>
          <thead>
            <tr><Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-48">Clasificación</Th><Th className="w-20 text-right">Cuotas</Th><Th className="w-32 text-right">Valor</Th></tr>
          </thead>
          <tbody>
            {byAsset(r.rows).map((x) => (
              <tr key={x.assetId}>
                <Td className={mono}>{x.code}</Td><Td>{x.name}</Td><Td>{x.category}</Td><Td className="text-right tabular-nums">{x.installments}</Td><MoneyTd value={x.total} showZero />
              </tr>
            ))}
            {total(4)}
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}
