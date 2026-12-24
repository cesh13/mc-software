// Reports of accounts-payable (docs/sistema/bancos-cxp.md). Browser-safe.
import { z } from 'zod'
import { isoDate, requiredText } from './fields.js'
import type { Money } from './money.js'
import type { ApDocumentSummary } from './payables.js'

// ── Reports ─────────────────────────────────────────────────────────────

export const AGING_BASES = ['due', 'issue'] as const
export type AgingBasis = (typeof AGING_BASES)[number]
export const agingQuery = z.object({
  at: isoDate, basis: z.enum(AGING_BASES).default('due'), partyId: z.string().optional(),
})
export const statementQuery = z.object({ partyId: requiredText('el proveedor', 60), from: isoDate, to: isoDate })
export const scheduleQuery = z.object({ to: isoDate.optional(), partyId: z.string().optional() })

export type AgingRow = {
  partyId: string; partyCode: string; partyName: string
  // One amount per bucket of the report, in order, and their sum.
  buckets: Money[]; total: Money
}
export type AgingDocument = {
  id: string; partyId: string; typeCode: string; number: string; issueDate: string; dueDate: string
  days: number; bucket: number; balance: Money
}
export type Aging = { at: string; basis: AgingBasis; labels: string[]; rows: AgingRow[]; totals: Money[]; total: Money; documents: AgingDocument[] }
// 'Por vencer', '1-30'…, '121 o más' from the upper limits [30, 60, 90, 120].
export function agingLabels(limits: number[]): string[] {
  const out = ['Por vencer']
  limits.forEach((to, i) => out.push(`${(limits[i - 1] ?? 0) + 1}-${to}`))
  out.push(`${(limits[limits.length - 1] ?? 0) + 1} o más`)
  return out
}
export function agingBucket(days: number, limits: number[]): number {
  if (days <= 0) return 0
  const i = limits.findIndex((to) => days <= to)
  return i < 0 ? limits.length + 1 : i + 1
}

export type SupplierStatementLine = {
  date: string; kind: 'document' | 'note' | 'payment'; id: string; reference: string; detail: string
  // Positive effect on what we owe / what lowers it.
  charge: Money; payment: Money; balance: Money
}
export type SupplierStatement = {
  partyId: string; partyCode: string; partyName: string; opening: Money; rows: SupplierStatementLine[]
  totalCharges: Money; totalPayments: Money; closing: Money
}
export type ScheduleWeek = { weekEnding: string; overdue: boolean; total: Money; documents: ApDocumentSummary[] }
export type ApControl = {
  // Balance of each payable account against the ledger at a date.
  rows: { accountId: string; accountCode: string; accountName: string; documents: Money; ledger: Money; difference: Money }[]
  // Documents not posted yet, which explain part of the difference.
  unposted: Money
}
