import { eq } from 'drizzle-orm'
import { RuleError } from '@accounting/shared/server'
import type { BudgetAmounts, BudgetReport, GlAccountType, budgetReportQuery } from '@accounting/shared'
import type { z } from 'zod'
import { isDebitNature } from '@accounting/shared'
import { coaBudgetGroupsRef as groupsRef } from '../refs.js'
import { centsToMoney, percentOf, toCents } from '../lib/cents.js'
import type { Ctx } from '../lib/context.js'
import { Chart, natured, toReportAccount } from './accounts.js'
import { aggregate, isTopOfType, rollUp, zeroSums, type Sums } from './balances.js'
import { budgetRows } from './budgets.js'
import { getCostCenter } from './cost-centers.js'
import { fiscalYearOf, periodsOfYear } from './fiscal-years.js'

type Cents = { annual: bigint; budget: bigint; actual: bigint }
const ZERO: Cents = { annual: 0n, budget: 0n, actual: 0n }
const plus = (a: Cents, b: Cents, sign = 1n): Cents =>
  ({ annual: a.annual + sign * b.annual, budget: a.budget + sign * b.budget, actual: a.actual + sign * b.actual })

function amounts(c: Cents): BudgetAmounts {
  return {
    annual: centsToMoney(c.annual), budget: centsToMoney(c.budget), actual: centsToMoney(c.actual),
    variance: centsToMoney(c.actual - c.budget), // Both sides share the sign for contra accounts (returns on sales): that is execution, not a negative one.
    executedPct: c.budget < 0n ? percentOf(-c.actual, -c.budget) : percentOf(c.actual, c.budget),
  }
}

// Budget amounts are natured (positive = the account's normal side); as sums
// they roll up the hierarchy exactly like movements do.
function asSums(type: GlAccountType, before: bigint, now: bigint): Sums {
  return isDebitNature(type)
    ? { prevDebit: before, prevCredit: 0n, debit: now, credit: 0n }
    : { prevDebit: 0n, prevCredit: before, debit: 0n, credit: now }
}

const TYPES: GlAccountType[] = ['ingresos', 'gastos', 'activo', 'pasivo', 'capital', 'orden', 'contra']

// Presupuesto contra real: months from..to of one fiscal year.
export function budgetReport(ctx: Ctx, q: z.output<typeof budgetReportQuery>): BudgetReport {
  if (q.from > q.to) throw new RuleError('El período inicial es posterior al final.', 400, 'invalid_range')
  const fiscalYear = fiscalYearOf(ctx, q.from)
  if (q.to > fiscalYear.endPeriod) {
    throw new RuleError(`Los dos meses deben ser del mismo ejercicio (${fiscalYear.name}).`, 400, 'range_across_years')
  }
  if (q.costCenterId) getCostCenter(ctx, q.costCenterId)
  const chart = Chart.load(ctx)
  const periods = periodsOfYear(fiscalYear)
  const [first, last] = [periods.indexOf(q.from), periods.indexOf(q.to)]

  // A parent's own budget (old data) counts only if nothing below it has one.
  const all = budgetRows(ctx, fiscalYear)
  const budgeted = new Set(all.map((r) => r.accountId))
  const ignored = new Set(all.filter((r) => chart.subtree(r.accountId).some((id) => id !== r.accountId && budgeted.has(id))).map((r) => r.accountId))
  const plan = all
    .filter((r) => !ignored.has(r.accountId) && (!q.costCenterId || r.costCenterId === q.costCenterId))
    .map((r) => {
      const months = r.months.map(toCents)
      const inRange = months.slice(first, last + 1).reduce((x, y) => x + y, 0n)
      // prev = months outside the range, so prev + current = the whole year.
      return { accountId: r.accountId, ...asSums(r.type, toCents(r.total) - inRange, inRange) }
    })
  const real = aggregate(ctx, { from: q.from, to: q.to, costCenterId: q.costCenterId, excludeClosing: true })
  const planned = rollUp(chart, plan)
  const moved = rollUp(chart, real)

  const cents = (type: GlAccountType, b: Sums = zeroSums(), a: Sums = zeroSums()): Cents => ({
    annual: natured(type, b.prevDebit + b.debit, b.prevCredit + b.credit),
    budget: natured(type, b.debit, b.credit),
    actual: natured(type, a.debit, a.credit),
  })
  const totals = new Map<GlAccountType, Cents>()
  const sections: BudgetReport['sections'] = []
  for (const type of TYPES) {
    const isResult = type === 'ingresos' || type === 'gastos'
    const rows: BudgetReport['sections'][number]['rows'] = []
    let total = ZERO
    for (const a of chart.accounts) {
      if (a.type !== type) continue
      // Balance accounts only matter here when they carry a budget.
      if (!planned.has(a.accountId) && (!isResult || !moved.has(a.accountId))) continue
      const c = cents(type, planned.get(a.accountId), moved.get(a.accountId))
      if (isTopOfType(chart, a)) total = plus(total, c)
      if (c.annual || c.budget || c.actual) rows.push({ ...toReportAccount(a), ...amounts(c) })
    }
    totals.set(type, total)
    if (isResult || rows.length) sections.push({ type, rows, total: amounts(total) })
  }

  return {
    fiscalYear, from: q.from, to: q.to, costCenterId: q.costCenterId ?? null, sections,
    result: amounts(plus(totals.get('ingresos')!, totals.get('gastos')!, -1n)),
    groups: groupTotals(ctx, chart, plan, real, cents),
    ignoredParents: [...ignored].map((id) => chart.byId.get(id)?.code ?? id).sort(),
  }
}

type Posted = ({ accountId: string } & Sums)[]

// Totals by agrupación: an account without one takes its nearest parent's.
function groupTotals(
  ctx: Ctx, chart: Chart, plan: Posted, real: Posted, cents: (t: GlAccountType, b?: Sums, a?: Sums) => Cents,
): BudgetReport['groups'] {
  const names = new Map(ctx.db.select().from(groupsRef).where(eq(groupsRef.empresaId, ctx.empresaId)).all().map((g) => [g.id, g]))
  const out = new Map<string, { code: string | null; name: string; type: GlAccountType; c: Cents }>()
  const add = (accountId: string, pick: (t: GlAccountType) => Cents) => {
    const account = chart.byId.get(accountId)
    if (!account || (account.type !== 'ingresos' && account.type !== 'gastos')) return
    const groupId = chart.chain(accountId).map((id) => chart.byId.get(id)!.budgetGroupId).find(Boolean)
    const group = groupId ? names.get(groupId) : undefined
    const key = `${group?.code ?? '\uffff'}|${account.type}`
    const row = out.get(key) ?? { code: group?.code ?? null, name: group?.name ?? 'Sin agrupación', type: account.type, c: ZERO }
    row.c = plus(row.c, pick(account.type))
    out.set(key, row)
  }
  for (const r of plan) add(r.accountId, (t) => cents(t, r))
  for (const r of real) add(r.accountId, (t) => cents(t, undefined, r))
  return [...out.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, { c, ...g }]) => ({ ...g, ...amounts(c) }))
}
