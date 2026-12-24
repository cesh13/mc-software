import { Decimal } from 'decimal.js'
import { toMoney } from '@accounting/shared'
import { pctOf, type Sheet } from './sheet.js'
import type { CalcInput } from './types.js'

// Contribution of this payment when part of the month was already paid. Below the
// monthly ceiling: rate on this base. Above: what is missing to the month's maximum.
export function contribution(base: string, priorBase: string, priorPaid: string, rate: string, ceiling: string | null): string {
  const month = new Decimal(base).plus(priorBase)
  if (ceiling === null || month.lte(ceiling)) return toMoney(pctOf(base, rate))
  return toMoney(Decimal.max(0, new Decimal(toMoney(pctOf(ceiling, rate))).minus(priorPaid)))
}

// ISSS, AFP and INCAF of the employee and the employer. Returns what the employee
// pays, which lowers the income tax base.
export function addContributions(sheet: Sheet, input: CalcInput): string {
  const { employee: e, params: p, prior: { month: m } } = input
  if (e.isEventual) return '0.00'
  let employee = new Decimal(0)
  const isssBase = sheet.base('isss')
  if (!e.skipIsss) {
    const { employeeRate, employerRate, monthlyCeiling } = p.isss
    employee = employee.plus(sheet.addKey('ISSS', contribution(isssBase, m.isssBase, m.isss, employeeRate, monthlyCeiling)))
    sheet.addKey('ISSSP', contribution(isssBase, m.isssBase, m.isssp, employerRate, monthlyCeiling))
  }
  if (input.headcount >= p.incaf.minWorkers) {
    sheet.addKey('INCAF', contribution(isssBase, m.isssBase, m.incaf, p.incaf.rate, p.incaf.monthlyCeiling))
  }
  if (e.pension !== 'NINGUNA') {
    const base = sheet.base('pension')
    const { employeeRate, employerRate, monthlyCeiling } = p.afp
    employee = employee.plus(sheet.addKey('AFP', contribution(base, m.pensionBase, m.afp, employeeRate, monthlyCeiling)))
    sheet.addKey('AFPP', contribution(base, m.pensionBase, m.afpp, employerRate, monthlyCeiling))
  }
  return toMoney(employee)
}
