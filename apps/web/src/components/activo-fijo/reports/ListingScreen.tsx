'use client'

import { Fragment, useState } from 'react'
import { formatDate } from '@/lib/format'
import { ReportShell } from '@/components/inventario/ReportShell'
import { todayIso } from '@/components/inventario/format'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { listingDoc } from '../export-docs'
import { RegisterFilters, useRegister, type RegisterFilter } from './RegisterFilters'

const TITLE = 'Listado de activos'

// Legacy listings by area, by category and by account, in one screen.
export function ListingScreen() {
  const [f, setF] = useState<RegisterFilter>({ at: todayIso(), groupBy: 'categoria', categoryId: '', locationId: '', custodianId: '', type: '', status: '' })
  const report = useRegister(f)
  const r = report.data
  const subtitle = `Al ${formatDate(f.at)}`
  const mono = 'font-mono text-xs'
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!r || !r.groups.length}
      exportDoc={r ? () => listingDoc(r, TITLE, subtitle) : null} filters={<RegisterFilters f={f} onChange={setF} />}
    >
      {r && (
        <Table aria-label={TITLE}>
          <thead>
            <tr>
              <Th>Código</Th><Th>Nombre</Th><Th>Modelo</Th><Th>Serie</Th><Th>Clasificación</Th><Th>Área</Th><Th>Responsable</Th><Th>Compra</Th>
              <Th>C. costo</Th><Th>Cta. activo</Th><Th>Cta. depre.</Th><Th>Cta. gasto</Th><Th className="text-right">Valor de compra</Th>
            </tr>
          </thead>
          <tbody>
            {r.groups.map((g) => (
              <Fragment key={g.key}>
                <tr><Td colSpan={13} className="bg-gray-50 font-semibold">{g.label}</Td></tr>
                {g.rows.map((x) => (
                  <tr key={x.assetId}>
                    <Td className={mono}>{x.code}</Td><Td>{x.name}</Td><Td>{x.model ?? ''}</Td><Td>{x.serial ?? ''}</Td><Td>{x.categoryName}</Td>
                    <Td>{x.locationName ?? ''}</Td><Td>{x.custodianName ?? ''}</Td><Td>{formatDate(x.acquisitionDate)}</Td>
                    <Td className={mono}>{x.costCenterCode ?? ''}</Td><Td className={mono}>{x.assetAccountCode ?? ''}</Td>
                    <Td className={mono}>{x.accumAccountCode ?? ''}</Td><Td className={mono}>{x.expenseAccountCode ?? ''}</Td><MoneyTd value={x.cost} showZero />
                  </tr>
                ))}
                <tr><Td colSpan={12} className="text-right font-semibold">Total {g.label} ({g.totals.count})</Td><MoneyTd value={g.totals.cost} bold showZero /></tr>
              </Fragment>
            ))}
            <tr className="bg-gray-100"><Td colSpan={12} className="text-right font-semibold">Total general ({r.totals.count})</Td><MoneyTd value={r.totals.cost} bold showZero /></tr>
          </tbody>
        </Table>
      )}
    </ReportShell>
  )
}
