'use client'

import { useState } from 'react'
import type { ExpiryRow } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { cx } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Field, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { expiryDoc, expiryStatus } from './export-summary-docs'
import { formatQty, todayIso } from './format'
import { GroupFilter, WarehouseFilter } from './ReportFilters'
import { ReportShell } from './ReportShell'
import { useReport } from './use-inventory'

const TITLE = 'Vencimientos por lote'
const RANGES = ['0', '30', '60', '90', '180', '365']

// Lotes con existencia vencidos o por vencer (legacy inrvence). Rojo: ya vencido.
export function ExpiryScreen() {
  const [at, setAt] = useState(todayIso())
  const [days, setDays] = useState('90')
  const [warehouseId, setWarehouseId] = useState('')
  const [groupId, setGroupId] = useState('')
  const report = useReport<ExpiryRow[]>('expiry', {
    at, days, warehouseId: warehouseId || undefined, groupId: groupId || undefined,
  }, !!at)
  const rows = report.data ?? []
  const subtitle = days === '0' ? `Vencidos hasta el ${formatDate(at)}` : `Vencidos y por vencer en ${days} días, al ${formatDate(at)}`
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!rows.length}
      emptyMessage="No hay lotes con existencia que venzan en ese plazo."
      exportDoc={rows.length ? () => expiryDoc(rows, TITLE, subtitle) : null}
      filters={
        <>
          <Field label="Vence en">
            <Select value={days} onChange={(e) => setDays(e.target.value)}>
              {RANGES.map((d) => <option key={d} value={d}>{d === '0' ? 'Hoy o antes' : `${d} días`}</option>)}
            </Select>
          </Field>
          <Field label="Al"><DateInput value={at} onChange={setAt} /></Field>
          <WarehouseFilter value={warehouseId} onChange={setWarehouseId} />
          <GroupFilter value={groupId} onChange={setGroupId} />
        </>
      }
    >
      <Table aria-label={TITLE}>
        <thead>
          <tr>
            <Th className="w-28">Vence</Th><Th className="w-52">Estado</Th><Th className="w-32">Lote</Th><Th className="w-36">Código</Th><Th>Descripción</Th>
            <Th className="w-20">Bodega</Th><Th className="w-20">Unidad</Th><Th className="w-28 text-right">Existencia</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.itemId}|${r.lotNo}|${r.warehouseCode}`} className={cx(r.daysLeft < 0 && 'text-red-700')}>
              <Td>{formatDate(r.expiresOn)}</Td><Td>{expiryStatus(r)}</Td><Td>{r.lotNo}</Td>
              <Td className="font-mono text-xs">{r.itemCode}</Td><Td>{r.itemName}</Td><Td className="font-mono text-xs">{r.warehouseCode}</Td>
              <Td className="text-xs">{r.unit}</Td><Td className="text-right tabular-nums">{formatQty(r.quantity)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </ReportShell>
  )
}
