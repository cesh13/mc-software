import type { ReportDoc, RunDetail } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { AMOUNT_COLUMNS, lineAmounts, totalAmounts } from './line-amounts'

// Same rows and totals as the payroll on screen.
export function runDoc(run: RunDetail): ReportDoc {
  const total = totalAmounts(run.lines)
  return {
    title: run.label, subtitle: `Fecha de pago ${formatDate(run.payDate)}${run.status === 'cerrada' ? '' : ' · BORRADOR'}`, orientation: 'landscape',
    sections: [{
      columns: [
        { label: 'Código', kind: 'code' }, { label: 'Empleado' }, { label: 'Departamento' }, { label: 'Días' },
        ...AMOUNT_COLUMNS.map((c) => ({ label: c.label, kind: 'money' as const, blankZero: true })),
      ],
      rows: [
        ...run.lines.map((l) => {
          const a = lineAmounts(l)
          return { cells: [l.employeeCode, l.employeeName, l.departmentName, l.daysWorked, ...AMOUNT_COLUMNS.map((c) => a[c.key])] }
        }),
        { cells: ['Total', null, null, null, ...AMOUNT_COLUMNS.map((c) => total[c.key])], style: 'total' as const },
      ],
    }],
    signatures: [{ name: '', role: 'Elaborado por' }, { name: '', role: 'Autorizado por' }],
  }
}
