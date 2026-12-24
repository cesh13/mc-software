import { addMoney, subMoney, type RunLine } from '@accounting/shared'

const byCode = (l: RunLine, ...codes: string[]): string =>
  addMoney('0.00', ...l.items.filter((i) => codes.includes(i.code)).map((i) => i.amount ?? '0.00'))

// The columns of the printed payroll. System concepts keep their code, so it identifies them.
export function lineAmounts(l: RunLine) {
  const [isss, afp, renta] = [byCode(l, 'ISSS'), byCode(l, 'AFP'), byCode(l, 'RENTA')]
  const salary = byCode(l, 'SUELDO')
  const gross = l.gross ?? '0.00'
  return {
    salary, otherIncome: subMoney(gross, salary), gross, isss, afp, renta,
    otherDeductions: subMoney(l.deductions ?? '0.00', addMoney(isss, afp, renta)), net: l.net ?? '0.00',
  }
}
export type LineAmounts = ReturnType<typeof lineAmounts>

export function totalAmounts(lines: RunLine[]): LineAmounts {
  const rows = lines.map(lineAmounts)
  const sum = (k: keyof LineAmounts) => addMoney('0.00', ...rows.map((r) => r[k]))
  return {
    salary: sum('salary'), otherIncome: sum('otherIncome'), gross: sum('gross'), isss: sum('isss'), afp: sum('afp'),
    renta: sum('renta'), otherDeductions: sum('otherDeductions'), net: sum('net'),
  }
}

export const AMOUNT_COLUMNS: { key: keyof LineAmounts; label: string }[] = [
  { key: 'salary', label: 'Sueldo' }, { key: 'otherIncome', label: 'Otros ingresos' }, { key: 'gross', label: 'Total ingresos' },
  { key: 'isss', label: 'ISSS' }, { key: 'afp', label: 'AFP' }, { key: 'renta', label: 'Renta' },
  { key: 'otherDeductions', label: 'Otros descuentos' }, { key: 'net', label: 'Líquido' },
]
