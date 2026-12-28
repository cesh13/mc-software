'use client'

import { useState } from 'react'
import { INV_DIRECTION_LABELS, type MovementSummary } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useWorkPeriod } from '@/lib/work-period'
import { DateInput } from '@/components/ui/date-input'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { lastDay } from './DocumentsScreen'
import { movementSummaryDoc } from './export-summary-docs'
import { formatQty } from './format'
import { GroupFilter, WarehouseFilter } from './ReportFilters'
import { ReportShell } from './ReportShell'
import { useReport } from './use-inventory'

const TITLE = 'Kárdex resumido'

// Kárdex resumido (legacy kardex3) con el resumen por tipo de movimiento (legacy inrmovi1).
export function KardexSummaryScreen() {
  const [period] = useWorkPeriod()
  const { can } = usePermissions()
  const costs = can('inv.cost.view')
  const [from, setFrom] = useState(`${period}-01`)
  const [to, setTo] = useState(lastDay(period))
  const [warehouseId, setWarehouseId] = useState('')
  const [groupId, setGroupId] = useState('')
  const valid = !!from && !!to && from <= to
  const report = useReport<MovementSummary>('movement-summary', {
    from, to, warehouseId: warehouseId || undefined, groupId: groupId || undefined,
  }, valid)
  const s = report.data
  const subtitle = `${formatDate(from)} al ${formatDate(to)}`
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!s || !s.byItem.length}
      emptyMessage={valid ? undefined : 'Escriba las dos fechas; la primera no puede ser posterior a la última.'}
      exportDoc={s?.byItem.length ? () => movementSummaryDoc(s, TITLE, subtitle, costs) : null}
      filters={
        <>
          <Field label="Desde"><DateInput value={from} onChange={setFrom} /></Field>
          <Field label="Hasta"><DateInput value={to} onChange={setTo} /></Field>
          <WarehouseFilter value={warehouseId} onChange={setWarehouseId} />
          <GroupFilter value={groupId} onChange={setGroupId} />
        </>
      }
    >
      {s && (
        <div className="flex flex-col gap-4">
          <div className="max-w-3xl">
            <h2 className="mb-1 text-sm font-semibold">Por tipo de movimiento</h2>
            <Table aria-label="Por tipo de movimiento">
              <thead>
                <tr>
                  <Th className="w-28">Movimiento</Th><Th className="w-16">Tipo</Th><Th>Nombre</Th>
                  <Th className="w-28 text-right">Documentos</Th><Th className="w-28 text-right">Cantidad</Th>{costs && <Th className="w-32 text-right">Valor</Th>}
                </tr>
              </thead>
              <tbody>
                {!s.byType.length && <tr><Td colSpan={6} className="text-gray-500">No hubo movimientos entre estas fechas.</Td></tr>}
                {s.byType.map((t) => (
                  <tr key={t.typeId}>
                    <Td>{INV_DIRECTION_LABELS[t.direction]}</Td><Td className="font-mono text-xs">{t.typeCode}</Td><Td>{t.typeName}</Td>
                    <Td className="text-right tabular-nums">{t.documents}</Td><Td className="text-right tabular-nums">{formatQty(t.quantity)}</Td>
                    {costs && <MoneyTd value={t.value} showZero />}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <div>
            <h2 className="mb-1 text-sm font-semibold">Por producto</h2>
            <ByItem s={s} costs={costs} />
          </div>
        </div>
      )}
    </ReportShell>
  )
}

function ByItem({ s, costs }: { s: MovementSummary; costs: boolean }) {
  const qty = (v: string) => <Td className="text-right tabular-nums">{formatQty(v)}</Td>
  return (
    <Table aria-label="Por producto">
      <thead>
        <tr>
          <Th className="w-36">Código</Th><Th>Descripción</Th><Th className="w-20">Unidad</Th>
          <Th className="w-24 text-right">Inicial</Th><Th className="w-24 text-right">Entradas</Th><Th className="w-24 text-right">Salidas</Th><Th className="w-24 text-right">Final</Th>
          {costs && <><Th className="w-28 text-right">Valor inicial</Th><Th className="w-28 text-right">Debe</Th><Th className="w-28 text-right">Haber</Th><Th className="w-28 text-right">Valor final</Th></>}
        </tr>
      </thead>
      <tbody>
        {s.byItem.map((r) => (
          <tr key={r.itemId}>
            <Td className="font-mono text-xs">{r.itemCode}</Td><Td>{r.itemName}</Td><Td className="text-xs">{r.unit}</Td>
            {qty(r.openingQty)}{qty(r.inQty)}{qty(r.outQty)}{qty(r.closingQty)}
            {costs && <><MoneyTd value={r.openingValue} showZero /><MoneyTd value={r.inValue} /><MoneyTd value={r.outValue} /><MoneyTd value={r.closingValue} showZero /></>}
          </tr>
        ))}
        {costs && (
          <tr>
            <Td colSpan={7} className="text-right font-semibold">Total</Td>
            <MoneyTd value={s.totals.openingValue} bold showZero /><MoneyTd value={s.totals.inValue} bold showZero />
            <MoneyTd value={s.totals.outValue} bold showZero /><MoneyTd value={s.totals.closingValue} bold showZero />
          </tr>
        )}
      </tbody>
    </Table>
  )
}
