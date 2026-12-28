import { Decimal } from 'decimal.js'
import { toMoney, type ParamValues, type SeveranceMeta } from '@accounting/shared'
import { addContributions } from './contributions.js'
import { addDays, daysInclusive, fullYears, maxDate } from './dates.js'
import { bracketTax, pctOf, Sheet } from './sheet.js'
import type { CalcInput, CalcLine } from './types.js'

const YEAR = 365

export function monthlySalary(i: CalcInput): Decimal {
  const { monthDays, dayHours } = i.params.jornada
  const s = new Decimal(i.employee.salary)
  return i.employee.payType === 'hora' ? s.mul(monthDays).mul(dayHours) : s
}

// Days of salary for the completed years; under one year uses the first tier.
function tierDays(p: ParamValues['aguinaldo'], years: number): number {
  const tiers = [...p.tiers].sort((a, b) => a.fromYears - b.fromYears)
  return [...tiers].reverse().find((t) => years >= t.fromYears)?.days ?? tiers[0]!.days
}

// Splits an aguinaldo into exempt and taxable, given what was exempted this year.
function exemptPart(i: CalcInput, amount: string): string {
  const left = Decimal.max(0, new Decimal(i.params.aguinaldo.exemptAmount).minus(i.prior.year.exemptAguinaldo))
  return toMoney(Decimal.min(amount, left))
}

export function calcAguinaldo(i: CalcInput & { year: number }): CalcLine {
  const { employee: e, params: p } = i
  const sheet = new Sheet(i)
  const cutoff = `${i.year}-${p.aguinaldo.cutoff}`
  const years = fullYears(e.hireDate, cutoff)
  const days = tierDays(p.aguinaldo, years)
  const salary = monthlySalary(i)
  const served = daysInclusive(e.hireDate, cutoff)
  const whole = salary.div(p.jornada.monthDays).mul(days)
  // A typed amount on the aguinaldo concept replaces the calculated one ("Editar aguinaldo").
  const concept = i.concepts.byKey('AGUINALDO')
  const typed = i.novelties.find((n) => n.conceptId === concept.id && n.amount !== null)
  const amount = typed
    ? sheet.add(concept, typed.amount!, { note: 'digitado' })
    : years >= 1
      ? sheet.add(concept, whole, { quantity: String(days), note: 'días' })
      : sheet.add(concept, whole.mul(Math.min(served, YEAR)).div(YEAR), { quantity: String(Math.min(served, YEAR)), note: 'proporcional, días de servicio' })
  const exempt = exemptPart(i, amount)
  sheet.exemptTax(exempt)
  const taxable = sheet.base('tax')
  if (new Decimal(taxable).gt(0)) {
    // The excess is taxed on top of an ordinary month: tax(month + excess) - tax(month).
    const { isss, afp, renta } = p
    const cap = (c: string | null) => (c === null ? salary : Decimal.min(salary, c))
    const base = salary
      .minus(e.skipIsss ? 0 : toMoney(pctOf(cap(isss.monthlyCeiling), isss.employeeRate)))
      .minus(e.pension === 'NINGUNA' ? 0 : toMoney(pctOf(cap(afp.monthlyCeiling), afp.employeeRate)))
    sheet.addKey('RENTA', new Decimal(bracketTax(renta.monthly, base.plus(taxable))).minus(bracketTax(renta.monthly, base)))
  }
  if (e.hasAlimony) sheet.addKey('PROCU', pctOf(amount, p.aguinaldo.alimonyRate), { note: `${p.aguinaldo.alimonyRate} %` })
  return sheet.finish({ daysWorked: '0', salary: e.salary, taxBase: taxable, exemptAguinaldo: exempt })
}

function severancePay(i: CalcInput, m: SeveranceMeta, salary: Decimal): { amount: Decimal; note: string } {
  const { indemnizacion: p, salario_minimo: { monthly }, jornada: { monthDays } } = i.params
  const years = new Decimal(daysInclusive(i.employee.hireDate, m.date)).div(YEAR)
  const daily = (capWages: number) => Decimal.min(salary, new Decimal(monthly).mul(capWages)).div(monthDays)
  if (m.reason === 'despido') {
    const d = daily(p.dismissalCapWages)
    return { amount: Decimal.max(d.mul(p.dismissalDays).mul(years), d.mul(p.dismissalMinDays)), note: `${years.toFixed(2)} años` }
  }
  if (m.reason === 'renuncia' && fullYears(i.employee.hireDate, addDays(m.date, 1)) >= p.resignationMinYears) {
    return { amount: daily(p.resignationCapWages).mul(p.resignationDays).mul(years), note: `${years.toFixed(2)} años` }
  }
  return { amount: new Decimal(0), note: '' }
}

// Final payment of one employee. `lastVacation` = end of the last vacation year enjoyed.
export function calcSeverance(i: CalcInput & { meta: SeveranceMeta; lastVacation: string | null }): CalcLine {
  const { employee: e, params: p, meta: m } = i
  const sheet = new Sheet(i)
  const salary = monthlySalary(i)
  const daily = salary.div(p.jornada.monthDays)
  sheet.addKey('SUELDO', daily.mul(m.pendingDays), { quantity: String(m.pendingDays), note: 'días pendientes' })

  let alimonyBase = new Decimal(0)
  const { amount, note } = severancePay(i, m, salary)
  alimonyBase = alimonyBase.plus(sheet.addKey('INDEM', amount, { note }))
  if (m.includeVacation) {
    const from = m.vacationFrom ?? (i.lastVacation ? addDays(i.lastVacation, 1) : e.hireDate)
    const days = daysInclusive(from, m.date)
    if (days > YEAR + 1) {
      sheet.warnings.push(`Se están pagando ${days} días de servicio de vacación pendiente. Si ya gozó alguna, indique desde cuándo se le debe.`)
    }
    const year = daily.mul(p.vacaciones.days).mul(new Decimal(p.vacaciones.premiumRate).div(100).plus(1))
    alimonyBase = alimonyBase.plus(sheet.addKey('VACPROP', year.mul(days).div(YEAR), { quantity: String(days), note: 'días de servicio' }))
  }
  let exempt = '0.00'
  if (m.includeAguinaldo) {
    // The aguinaldo year runs from one 12 December to the next.
    const thisCutoff = `${m.date.slice(0, 4)}-${p.aguinaldo.cutoff}`
    const lastCutoff = m.date > thisCutoff ? thisCutoff : `${Number(m.date.slice(0, 4)) - 1}-${p.aguinaldo.cutoff}`
    const days = Math.min(YEAR, daysInclusive(maxDate(addDays(lastCutoff, 1), e.hireDate), m.date))
    const whole = daily.mul(tierDays(p.aguinaldo, fullYears(e.hireDate, m.date)))
    const paid = sheet.addKey('AGUIPROP', whole.mul(days).div(YEAR), { quantity: String(days), note: 'días de servicio' })
    exempt = exemptPart(i, paid)
    sheet.exemptTax(exempt)
    alimonyBase = alimonyBase.plus(paid)
  }
  sheet.addTyped()
  const taxable = sheet.base('tax')
  const contributions = addContributions(sheet, i)
  const taxBase = toMoney(Decimal.max(0, new Decimal(taxable).minus(contributions)))
  if (e.isEventual) sheet.addKey('RENTA', pctOf(taxBase, e.isForeign ? p.renta.foreignRate : p.renta.eventualRate))
  else {
    // Monthly table over everything paid this month, minus what was already withheld.
    const month = bracketTax(p.renta.monthly, new Decimal(taxBase).plus(i.prior.month.taxBase))
    sheet.addKey('RENTA', Decimal.max(0, new Decimal(month).minus(i.prior.month.renta)))
  }
  if (e.hasAlimony) sheet.addKey('PROCU', pctOf(alimonyBase, p.aguinaldo.alimonyRate), { note: `${p.aguinaldo.alimonyRate} %` })
  return sheet.finish({ daysWorked: String(m.pendingDays), salary: e.salary, taxBase, exemptAguinaldo: exempt })
}
