// Comparative statements and balances by cost center (Zod schemas + types). Browser-safe.
import { z } from 'zod'
import { isPeriod } from './period.js'
import type { Money } from './money.js'
import { BALANCE_SHEET_MODES, type ReportAccount } from './gl.js'

const period = z.string().refine(isPeriod, 'Período inválido (AAAA-MM).')
const id = z.string().trim().min(1)

export const COMPARATIVE_REPORTS = ['comprobacion', 'general', 'resultados'] as const
export type ComparativeReportKind = (typeof COMPARATIVE_REPORTS)[number]

// `period` is compared against `basePeriod`. For 'resultados' each side is a
// range: from/baseFrom default to the start of its fiscal year.
export const comparativeQuery = z.object({
  report: z.enum(COMPARATIVE_REPORTS),
  period,
  basePeriod: period,
  from: period.optional(),
  baseFrom: period.optional(),
  saldos: z.enum(BALANCE_SHEET_MODES).default('acumulado'),
  costCenterId: id.optional(),
})
export type ComparativeQuery = z.input<typeof comparativeQuery>
export type ComparativeAmounts = {
  current: Money; base: Money; change: Money
  // change / |base| × 100 with two decimals; null when the base is zero.
  changePct: string | null
}
export type ComparativeRow = ReportAccount & ComparativeAmounts
export type ComparativeSection = { title: string; rows: ComparativeRow[]; total: ComparativeAmounts | null }
export type ComparativeReport = {
  report: ComparativeReportKind
  current: { from: string | null; to: string }
  base: { from: string | null; to: string }
  sections: ComparativeSection[]
  // Results and grand totals under the sections.
  summary: ({ label: string } & ComparativeAmounts)[]
}

// 'acumulado' = balance at the end of `period`; 'mensual' = movement of the month.
export const costCenterBalancesQuery = z.object({
  period,
  saldos: z.enum(BALANCE_SHEET_MODES).default('acumulado'),
})
export type CostCenterBalancesQuery = z.input<typeof costCenterBalancesQuery>
export type CostCenterBalanceRow = ReportAccount & {
  // Same order as `centers`.
  amounts: Money[]
  total: Money
}
export type CostCenterBalances = {
  period: string
  saldos: (typeof BALANCE_SHEET_MODES)[number]
  // id null = lines of an account that requires a cost center but carry none.
  centers: { id: string | null; code: string; name: string }[]
  rows: CostCenterBalanceRow[]
  // ingresos − gastos of each center.
  results: Money[]
  totalResult: Money
}
