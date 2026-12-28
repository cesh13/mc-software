import { and, asc, eq, isNull } from 'drizzle-orm'
import { RuleError, newId, nowIso } from '@accounting/shared/server'
import type { Budget, BudgetRow, FiscalYear, budgetRowInput } from '@accounting/shared'
import type { z } from 'zod'
import { glBudgets as b, glCostCenters as cc } from '../schema.js'
import { coaAccountsRef as acc } from '../refs.js'
import { centsToMoney, normalizeMoney, toCents } from '../lib/cents.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { getAccount } from './accounts.js'
import { getCostCenter } from './cost-centers.js'
import { createFiscalYear, fiscalYearOf, periodsOfYear } from './fiscal-years.js'

export type YearRef = FiscalYear & { id: string }

// Budgets need a stored fiscal year: the default calendar year is saved on first use.
export function ensureFiscalYear(ctx: Ctx, period: string): YearRef {
  const fy = fiscalYearOf(ctx, period)
  const saved = fy.id ? fy : createFiscalYear(ctx, { name: fy.name, startPeriod: fy.startPeriod, endPeriod: fy.endPeriod })
  return saved as YearRef
}

// Rows with at least one amount, by account code and cost center.
export function budgetRows(ctx: Ctx, fy: FiscalYear): BudgetRow[] {
  if (!fy.id) return []
  const size = periodsOfYear(fy).length
  const found = ctx.db
    .select({
      accountId: b.accountId, code: acc.code, name: acc.name, type: acc.type, isDetail: acc.isDetail,
      costCenterId: b.costCenterId, costCenterCode: cc.code, costCenterName: cc.name, month: b.month, amount: b.amount,
    })
    .from(b)
    .innerJoin(acc, eq(acc.id, b.accountId))
    .leftJoin(cc, eq(cc.id, b.costCenterId))
    .where(and(eq(b.empresaId, ctx.empresaId), eq(b.fiscalYearId, fy.id)))
    .orderBy(asc(acc.code), asc(cc.code), asc(b.month))
    .all()
  const rows = new Map<string, BudgetRow & { cents: bigint[] }>()
  for (const { month, amount, ...head } of found) {
    if (month < 1 || month > size) continue
    const key = `${head.accountId}|${head.costCenterId ?? ''}`
    const row = rows.get(key) ?? { ...head, months: [], total: '0.00', cents: Array<bigint>(size).fill(0n) }
    row.cents[month - 1] = row.cents[month - 1]! + toCents(amount)
    rows.set(key, row)
  }
  return [...rows.values()]
    .filter((r) => r.cents.some((n) => n !== 0n))
    .map(({ cents, ...r }) => ({
      ...r, months: cents.map(centsToMoney), total: centsToMoney(cents.reduce((x, y) => x + y, 0n)),
    }))
}

export function getBudget(ctx: Ctx, period: string): Budget {
  const fiscalYear = fiscalYearOf(ctx, period)
  return { fiscalYear, periods: periodsOfYear(fiscalYear), rows: budgetRows(ctx, fiscalYear) }
}

export type RowKey = { accountId: string; costCenterId: string | null }

// Writes the twelve months of one row. Months never budgeted stay without a
// record; existing ones are updated, down to 0.00.
export function writeRow(ctx: Ctx, fy: YearRef, key: RowKey, months: string[]): void {
  const mine = and(
    eq(b.empresaId, ctx.empresaId), eq(b.fiscalYearId, fy.id), eq(b.accountId, key.accountId),
    key.costCenterId ? eq(b.costCenterId, key.costCenterId) : isNull(b.costCenterId),
  )
  const existing = new Map(ctx.db.select({ id: b.id, month: b.month }).from(b).where(mine).all().map((r) => [r.month, r.id]))
  const updatedAt = nowIso()
  months.forEach((value, i) => {
    const amount = normalizeMoney(value)
    const id = existing.get(i + 1)
    if (id) ctx.db.update(b).set({ amount, updatedAt }).where(eq(b.id, id)).run()
    else if (amount !== '0.00') {
      ctx.db.insert(b).values({ id: newId(), empresaId: ctx.empresaId, fiscalYearId: fy.id, ...key, month: i + 1, amount, updatedAt }).run()
    }
  })
}

export function saveBudgetRow(ctx: Ctx, input: z.output<typeof budgetRowInput>): Budget {
  inTx(ctx, (tx) => {
    const fy = ensureFiscalYear(tx, input.period)
    const size = periodsOfYear(fy).length
    if (input.months.length !== size) {
      throw new RuleError(`El ejercicio tiene ${size} meses; se recibieron ${input.months.length}.`, 400, 'wrong_month_count')
    }
    const account = getAccount(tx, input.accountId)
    const costCenterId = input.costCenterId ?? null
    const before = budgetRows(tx, fy).find((r) => r.accountId === account.accountId && r.costCenterId === costCenterId)
    // An imported row on a parent or inactive account can still be corrected or cleared.
    if (!before) {
      if (!account.isDetail) throw new RuleError(`La cuenta ${account.code} no es de detalle.`, 400, 'account_not_detail')
      if (!account.isActive) throw new RuleError(`La cuenta ${account.code} está inactiva.`, 400, 'account_inactive')
      if (costCenterId) {
        if (!account.requiresCostCenter) {
          throw new RuleError(`La cuenta ${account.code} no usa centro de costo.`, 400, 'cost_center_not_allowed')
        }
        getCostCenter(tx, costCenterId)
      }
    }
    writeRow(tx, fy, { accountId: account.accountId, costCenterId }, input.months)
    auditIn(tx, 'presupuestar', 'budget', fy.id, {
      fiscalYear: fy.name, account: account.code, costCenterId, before: before?.months ?? null, after: input.months.map(normalizeMoney),
    })
  })
  return getBudget(ctx, input.period)
}
