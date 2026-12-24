import { Decimal } from 'decimal.js'
import { toMoney, type AbsenceKind } from '@accounting/shared'
import { addContributions } from './contributions.js'
import { addDays, days30, daysInclusive, maxDate, minDate, overlapDays } from './dates.js'
import { bracketTax, pctOf, Sheet } from './sheet.js'
import type { CalcInput, CalcLine } from './types.js'

export type PlanillaInput = CalcInput & {
  dateFrom: string
  dateTo: string
  fortnight: 0 | 1 | 2
  absences: { kind: AbsenceKind; dateFrom: string; dateTo: string; minutes: number }[]
  vacations: { startDate: string; days: number }[]
}

const inside = (date: string, i: PlanillaInput) => date >= i.dateFrom && date <= i.dateTo

// Days paid as ordinary salary, on a 30-day month.
function workedDays(i: PlanillaInput): number {
  const from = maxDate(i.dateFrom, i.employee.hireDate)
  const to = i.employee.terminationDate ? minDate(i.dateTo, i.employee.terminationDate) : i.dateTo
  const total = days30(from, to)
  const unpaid = i.absences
    .filter((a) => a.kind !== 'permiso_con_pago' && a.kind !== 'tardanza')
    .reduce((n, a) => n + overlapDays(a.dateFrom, a.dateTo, from, to), 0)
  // Absent every calendar day: nothing, even if the month does not have 30 days.
  if (unpaid > 0 && unpaid >= daysInclusive(from, to)) return 0
  const vacation = i.vacations.reduce((n, v) => n + overlapDays(v.startDate, addDays(v.startDate, v.days - 1), from, to), 0)
  return Math.max(0, total - unpaid - vacation)
}

function addIncomes(sheet: Sheet, i: PlanillaInput, days: number): void {
  const { employee: e, params: p } = i
  const { monthDays, dayHours } = p.jornada
  const salary = new Decimal(e.salary)
  const daily = e.payType === 'hora' ? salary.mul(dayHours) : salary.div(monthDays)
  const hourly = e.payType === 'hora' ? salary : daily.div(dayHours)

  const typedHours = i.novelties.filter((n) => n.kind === 'horas').reduce((a, n) => a.plus(n.quantity ?? 0), new Decimal(0))
  if (e.payType === 'hora' && typedHours.gt(0)) sheet.addKey('SUELDO', salary.mul(typedHours), { quantity: typedHours.toString(), note: 'horas' })
  else sheet.addKey('SUELDO', daily.mul(days), { quantity: String(days), note: 'días' })

  for (const n of i.novelties) {
    if (n.kind !== 'hora_extra' || !n.quantity) continue
    const cls = p.horas_extras.classes.find((c) => c.code === n.overtimeCode)
    if (!cls) sheet.warnings.push(`La clase de hora extra ${n.overtimeCode} no existe en los parámetros.`)
    else sheet.addKey('HEXTRA', hourly.mul(n.quantity).mul(cls.multiplier), { quantity: n.quantity, note: cls.name })
  }
  // Vacations are paid whole, with the premium, in the payroll of the day they start.
  for (const v of i.vacations.filter((x) => inside(x.startDate, i))) {
    const pay = sheet.addKey('VACACION', daily.mul(v.days), { quantity: String(v.days) })
    sheet.addKey('PRIMAVAC', pctOf(pay, p.vacaciones.premiumRate), { note: `${p.vacaciones.premiumRate} %` })
  }
  for (const a of i.absences) {
    if (a.kind === 'incapacidad') {
      const paidTo = minDate(a.dateTo, addDays(a.dateFrom, p.incapacidad.employerDays - 1))
      const n = overlapDays(a.dateFrom, paidTo, i.dateFrom, i.dateTo)
      sheet.addKey('INCAP', pctOf(daily.mul(n), p.incapacidad.rate), { quantity: String(n) })
    }
    if (a.kind === 'tardanza' && inside(a.dateFrom, i)) {
      sheet.addKey('TARDANZA', hourly.div(60).mul(a.minutes), { quantity: String(a.minutes), note: 'minutos' })
    }
  }
}

function addTax(sheet: Sheet, i: PlanillaInput, taxBase: string): void {
  const { employee: e, params: { renta }, prior: { year } } = i
  if (e.isEventual) {
    const rate = e.isForeign ? renta.foreignRate : renta.eventualRate
    sheet.addKey('RENTA', pctOf(taxBase, rate), { note: `${rate} %` })
    return
  }
  const month = Number(i.dateTo.slice(5, 7))
  const recalc = i.fortnight !== 1 && !e.skipRecalc
    && ((month === 6 && renta.recalcJune) || (month === 12 && renta.recalcDecember))
  if (!recalc) {
    sheet.addKey('RENTA', bracketTax(i.fortnight === 0 ? renta.monthly : renta.biweekly, taxBase))
    return
  }
  // Whole year so far on the June or December table, minus what was withheld.
  const due = bracketTax(month === 6 ? renta.june : renta.december, new Decimal(year.taxBase).plus(taxBase))
  sheet.addKey('RENTA', Decimal.max(0, new Decimal(due).minus(year.renta)), { note: 'recálculo' })
  const first = i.employee.hireDate.slice(0, 4) === i.dateTo.slice(0, 4) ? Number(i.employee.hireDate.slice(5, 7)) : 1
  const expected = month - first
  if (year.months < expected) {
    sheet.warnings.push(`El recálculo de renta solo encontró ${year.months} de ${expected} meses anteriores: registre la renta acumulada del empleado.`)
  }
}

export function calcPlanilla(i: PlanillaInput): CalcLine {
  const sheet = new Sheet(i)
  const days = workedDays(i)
  addIncomes(sheet, i, days)
  sheet.addTyped()
  const taxable = sheet.base('tax')
  const contributions = addContributions(sheet, i)
  const taxBase = toMoney(Decimal.max(0, new Decimal(taxable).minus(contributions)))
  addTax(sheet, i, taxBase)
  return sheet.finish({ daysWorked: String(days), salary: i.employee.salary, taxBase, exemptAguinaldo: '0.00' })
}
