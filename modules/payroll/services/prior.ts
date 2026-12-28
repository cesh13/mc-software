import { and, eq, inArray, like } from 'drizzle-orm'
import { addMoney } from '@accounting/shared'
import { payConcepts as c, payPriorIncome as pi, payRunItems as i, payRunLines as l, payRuns as r } from '../schema.js'
import type { Prior } from '../lib/calc/types.js'
import type { Ctx } from '../lib/context.js'

const zero = (): Prior => ({
  month: { isssBase: '0.00', isss: '0.00', isssp: '0.00', incaf: '0.00', pensionBase: '0.00', afp: '0.00', afpp: '0.00', taxBase: '0.00', renta: '0.00' },
  year: { taxBase: '0.00', renta: '0.00', exemptAguinaldo: '0.00', months: 0 },
})
const MONTH_KEYS = { ISSS: 'isss', ISSSP: 'isssp', INCAF: 'incaf', AFP: 'afp', AFPP: 'afpp', RENTA: 'renta' } as const

// What closed runs already paid each employee in the month and the year of `period`,
// plus the income registered by hand (other employers, months before this system).
export function priorAmounts(ctx: Ctx, period: string): (employeeId: string) => Prior {
  const year = period.slice(0, 4)
  const out = new Map<string, Prior>()
  const months = new Map<string, Set<string>>()
  const of = (id: string) => out.get(id) ?? out.set(id, zero()).get(id)!

  const lines = ctx.db.select({ l, period: r.period, type: r.type }).from(l).innerJoin(r, eq(r.id, l.runId))
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.status, 'cerrada'), like(r.period, `${year}-%`))).all()
    .filter((x) => x.period <= period)
  for (const { l: line, period: p, type } of lines) {
    const { month: m, year: y } = of(line.employeeId)
    y.taxBase = addMoney(y.taxBase, line.taxBase)
    y.exemptAguinaldo = addMoney(y.exemptAguinaldo, line.exemptAguinaldo)
    if (type === 'planilla' && p < period) months.set(line.employeeId, (months.get(line.employeeId) ?? new Set()).add(p))
    // The aguinaldo was taxed on its own: it does not count for the month's table or ceilings.
    if (p !== period || type === 'aguinaldo') continue
    m.isssBase = addMoney(m.isssBase, line.isssBase)
    m.pensionBase = addMoney(m.pensionBase, line.pensionBase)
    m.taxBase = addMoney(m.taxBase, line.taxBase)
  }
  const info = new Map(lines.map((x) => [x.l.id, x]))
  const items = ctx.db.select({ lineId: i.lineId, amount: i.amount, key: c.systemKey }).from(i)
    .innerJoin(c, eq(c.id, i.conceptId))
    .innerJoin(l, eq(l.id, i.lineId)).innerJoin(r, eq(r.id, l.runId))
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.status, 'cerrada'), like(r.period, `${year}-%`), inArray(c.systemKey, Object.keys(MONTH_KEYS)))).all()
  for (const item of items) {
    const x = info.get(item.lineId)
    if (!x) continue
    const prior = of(x.l.employeeId)
    if (item.key === 'RENTA') prior.year.renta = addMoney(prior.year.renta, item.amount)
    if (x.period === period && x.type !== 'aguinaldo') {
      const k = MONTH_KEYS[item.key as keyof typeof MONTH_KEYS]
      prior.month[k] = addMoney(prior.month[k], item.amount)
    }
  }
  for (const [id, set] of months) of(id).year.months = set.size
  for (const x of ctx.db.select().from(pi).where(and(eq(pi.empresaId, ctx.empresaId), eq(pi.year, Number(year)))).all()) {
    const { year: y } = of(x.employeeId)
    y.taxBase = addMoney(y.taxBase, x.taxable)
    y.renta = addMoney(y.renta, x.withheld)
    // Registered by hand: taken as complete, so no "missing months" warning.
    y.months = 12
  }
  return (id) => out.get(id) ?? zero()
}
