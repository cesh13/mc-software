'use client'

import { useState } from 'react'
import { STOCK_ALERT_LABELS, STOCK_ALERTS, type StockAlert, type StockAlertRow } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { DateInput } from '@/components/ui/date-input'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { stockAlertsDoc } from './export-summary-docs'
import { formatQty, todayIso } from './format'
import { GroupFilter } from './ReportFilters'
import { ReportShell } from './ReportShell'
import { useReport } from './use-inventory'

const TITLE = 'Advertencias de existencia'
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4)

// Reporte de Advertencias (legacy inrexis1): existencia de todas las bodegas contra mínimo y máximo.
export function StockAlertsScreen() {
  const [at, setAt] = useState(todayIso())
  const [alert, setAlert] = useState<StockAlert>('bajo_minimo')
  const [days, setDays] = useState('90')
  const [groupId, setGroupId] = useState('')
  const idle = alert === 'sin_salidas'
  const report = useReport<StockAlertRow[]>('alerts', {
    at, alert, days: idle ? days : undefined, groupId: groupId || undefined,
  }, !!at && (!idle || !!days))
  const rows = report.data ?? []
  const subtitle = `${STOCK_ALERT_LABELS[alert]}${idle ? ` (${days} días)` : ''} al ${formatDate(at)}`
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!rows.length}
      emptyMessage="Ningún producto está en esa condición."
      exportDoc={rows.length ? () => stockAlertsDoc(rows, TITLE, subtitle) : null}
      filters={
        <>
          <Field label="Mostrar">
            <Select value={alert} onChange={(e) => setAlert(e.target.value as StockAlert)}>
              {STOCK_ALERTS.map((a) => <option key={a} value={a}>{STOCK_ALERT_LABELS[a]}</option>)}
            </Select>
          </Field>
          {idle && <Field label="Días sin salidas" className="w-28"><Input value={days} inputMode="numeric" onChange={(e) => setDays(digits(e.target.value))} /></Field>}
          <Field label="Al"><DateInput value={at} onChange={setAt} /></Field>
          <GroupFilter value={groupId} onChange={setGroupId} />
        </>
      }
    >
      <p className="mb-1 text-xs text-gray-500">{rows.length} productos</p>
      <Table aria-label={TITLE}>
        <thead>
          <tr>
            <Th className="w-36">Código</Th><Th>Descripción</Th><Th className="w-20">Grupo</Th><Th className="w-20">Unidad</Th>
            <Th className="w-28 text-right">Existencia</Th><Th className="w-24 text-right">Mínimo</Th><Th className="w-24 text-right">Máximo</Th>
            <Th className="w-28 text-right">Por reponer</Th><Th className="w-28">Última entrada</Th><Th className="w-28">Última salida</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.itemId}>
              <Td className="font-mono text-xs">{r.itemCode}</Td><Td>{r.itemName}</Td>
              <Td className="font-mono text-xs">{r.groupCode ?? ''}</Td><Td className="text-xs">{r.unit}</Td>
              <Td className="text-right tabular-nums">{formatQty(r.quantity)}</Td>
              <Td className="text-right tabular-nums">{formatQty(r.minQty)}</Td><Td className="text-right tabular-nums">{formatQty(r.maxQty)}</Td>
              <Td className="text-right font-medium tabular-nums">{formatQty(r.suggested)}</Td>
              <Td>{formatDate(r.lastIn)}</Td><Td>{formatDate(r.lastOut)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </ReportShell>
  )
}
