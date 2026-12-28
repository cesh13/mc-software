'use client'

import type { RunDetail, RunLine } from '@accounting/shared'
import { cx } from '@/components/ui/button'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { useSeesSalaries } from '../use-payroll'
import { AMOUNT_COLUMNS, lineAmounts, totalAmounts } from './line-amounts'

export function LinesTable({ run, onOpen }: { run: RunDetail; onOpen: (l: RunLine) => void }) {
  const sees = useSeesSalaries()
  if (!run.lines.length) {
    return <p className="py-6 text-sm text-gray-500">{run.status === 'anulada' ? 'La planilla se anuló sin calcular.' : 'Todavía no se ha calculado. Digite las novedades y presione Calcular.'}</p>
  }
  const total = totalAmounts(run.lines)
  return (
    <Table aria-label="Empleados de la planilla" className="print:text-[10px]">
      <thead>
        <tr>
          <Th className="w-20">Código</Th><Th>Empleado</Th><Th className="w-14 text-right">Días</Th>
          {sees && AMOUNT_COLUMNS.map((c) => <Th key={c.key} className="text-right">{c.label}</Th>)}
        </tr>
      </thead>
      <tbody>
        {run.lines.map((l) => {
          const a = lineAmounts(l)
          return (
            <tr key={l.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer print:break-inside-avoid')} onClick={() => onOpen(l)} onKeyDown={(e) => e.key === 'Enter' && onOpen(l)}>
              <Td className="font-mono text-xs">{l.employeeCode}</Td>
              <Td>{l.employeeName}{l.departmentName && <span className="text-xs text-gray-500"> · {l.departmentName}</span>}</Td>
              <Td className="text-right tabular-nums">{l.daysWorked}</Td>
              {sees && AMOUNT_COLUMNS.map((c) => <MoneyTd key={c.key} value={a[c.key]} bold={c.key === 'net'} />)}
            </tr>
          )
        })}
        {sees && (
          <tr className="border-t-2 border-gray-300 bg-gray-50">
            <Td colSpan={3} className="font-semibold">Total ({run.lines.length} {run.lines.length === 1 ? 'empleado' : 'empleados'})</Td>
            {AMOUNT_COLUMNS.map((c) => <MoneyTd key={c.key} value={total[c.key]} bold />)}
          </tr>
        )}
      </tbody>
    </Table>
  )
}
