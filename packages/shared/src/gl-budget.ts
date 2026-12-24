// Budget by account and cost center, and its report against actuals. Browser-safe.
import { z } from 'zod'
import { isPeriod } from './period.js'
import type { Money } from './money.js'
import type { FiscalYear, GlAccountType, ReportAccount } from './gl.js'

const period = z.string().refine(isPeriod, 'Período inválido (AAAA-MM).')
const id = z.string().trim().min(1)
const amount = z.string().trim().regex(/^-?\d{1,13}(\.\d{1,2})?$/, 'Monto inválido.')

// Budgets belong to a fiscal year, named by any month inside it. Without a
// saved fiscal year the calendar year is used, and saved with the first budget.
export const budgetQuery = z.object({ period })
export const budgetRowInput = z.object({
  period,
  accountId: id,
  // Only for accounts that use cost centers; null = the account as a whole.
  costCenterId: id.nullish(),
  // One amount per month of the fiscal year, in order. All zeros removes the row.
  months: z.array(amount).min(1).max(24),
})
export type BudgetRowInput = z.input<typeof budgetRowInput>
export const budgetCopyInput = z.object({
  // Any month of the fiscal year to fill and of the one to copy.
  period,
  fromPeriod: period,
  source: z.enum(['presupuesto', 'real']),
  // '5' raises every amount 5 %; '-10' lowers it 10 %.
  percent: z.string().trim().regex(/^-?\d{1,3}(\.\d{1,2})?$/, 'Porcentaje inválido.').default('0'),
  // Needed when the target year already has a budget: it is replaced whole.
  replace: z.boolean().default(false),
})
export type BudgetCopyInput = z.input<typeof budgetCopyInput>

export type BudgetRow = {
  accountId: string; code: string; name: string; type: GlAccountType; isDetail: boolean
  costCenterId: string | null; costCenterCode: string | null; costCenterName: string | null
  months: Money[]; total: Money
}
export type Budget = { fiscalYear: FiscalYear; periods: string[]; rows: BudgetRow[] }

export const budgetReportQuery = z.object({
  from: period, to: period, costCenterId: id.optional(),
})
export type BudgetReportQuery = z.input<typeof budgetReportQuery>
export type BudgetAmounts = {
  // Whole fiscal year.
  annual: Money
  // Months from..to.
  budget: Money; actual: Money
  // actual − budget.
  variance: Money
  // actual / budget × 100; null without budget.
  executedPct: string | null
}
export type BudgetReport = {
  fiscalYear: FiscalYear; from: string; to: string; costCenterId: string | null
  sections: { type: GlAccountType; rows: (ReportAccount & BudgetAmounts)[]; total: BudgetAmounts }[]
  // ingresos − gastos.
  result: BudgetAmounts
  // By budget grouping (agrupación) and account type; code null = accounts without one.
  groups: ({ code: string | null; name: string; type: GlAccountType } & BudgetAmounts)[]
  // Parent accounts whose own budget is left out because their sub-accounts have one.
  ignoredParents: string[]
}
