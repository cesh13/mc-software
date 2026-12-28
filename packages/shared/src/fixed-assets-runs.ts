// Depreciation runs and reports of fixed assets. Browser-safe.
import { z } from 'zod'
import type { Money } from './money.js'
import { isIsoDate, isPeriod } from './period.js'

const period = z.string().refine(isPeriod, 'Mes inválido (AAAA-MM).')
const date = z.string().refine(isIsoDate, 'Fecha inválida (AAAA-MM-DD).')

export const faPreviewInput = z.object({
  period,
  // Entry date, inside the month. Empty = last day.
  date: date.nullish(),
  // Assets whose missed installments are posted now, besides this month's.
  catchUp: z.array(z.string()).max(5000).default([]),
})
export const faRunInput = faPreviewInput.extend({
  // Accept that earlier months stay without a run (they lengthen the asset's life).
  allowGap: z.boolean().default(false),
  // Total shown in the preview; the run is refused if it no longer matches.
  expectedTotal: z.string().optional(),
})
export const faVoidRunInput = z.object({
  reason: z.string().trim().min(5, 'Escriba el motivo (al menos 5 caracteres).').max(200),
})

export type FaRunLine = {
  assetId: string; assetCode: string; assetName: string; categoryName: string
  amount: Money; installments: number; installmentNo: number; lifeMonths: number | null
  expenseAccountId: string | null; expenseAccountCode: string | null
  accumAccountId: string | null; accumAccountCode: string | null
  costCenterId: string | null; costCenterCode: string | null
}
export type FaPreviewLine = FaRunLine & { missed: number }
export type FaProblem = { assetId: string | null; code: string; message: string }
export type FaPreview = {
  period: string; date: string; concept: string; total: Money
  lines: FaPreviewLine[]
  // Reasons the run cannot be posted; empty = ready.
  problems: FaProblem[]
  // Months since the last run that have none.
  gap: string[]
  posts: boolean
}

export type FaRunStatus = 'vigente' | 'anulada'
export type FaRunSummary = {
  id: string; period: string; date: string; status: FaRunStatus; total: Money; lineCount: number
  entryId: string | null; entryLabel: string | null; imported: boolean
  createdAt: string; voidedAt: string | null; voidReason: string | null
  // Only the last live run can be voided.
  canVoid: boolean
}
export type FaRun = FaRunSummary & { lines: FaRunLine[] }

// ── Reports ─────────────────────────────────────────────────────────────

export const FA_GROUPS = ['categoria', 'area', 'responsable', 'cuenta'] as const
export type FaGroupBy = (typeof FA_GROUPS)[number]
export const FA_GROUP_LABELS: Record<FaGroupBy, string> = {
  categoria: 'Clasificación', area: 'Área o ubicación', responsable: 'Responsable', cuenta: 'Cuenta contable del activo',
}

export const faRegisterQuery = z.object({
  at: date,
  groupBy: z.enum(FA_GROUPS).default('categoria'),
  categoryId: z.string().optional(), locationId: z.string().optional(), custodianId: z.string().optional(),
  type: z.enum(['depreciable', 'no_depreciable']).optional(),
  status: z.enum(['vigente', 'depreciado']).optional(),
})
export type FaRegisterRow = {
  assetId: string; code: string; name: string; model: string | null; serial: string | null
  acquisitionDate: string; categoryName: string; locationName: string | null; custodianName: string | null
  assetAccountCode: string | null; accumAccountCode: string | null; expenseAccountCode: string | null; costCenterCode: string | null
  lifeMonths: number | null; isDepreciable: boolean
  cost: Money; salvage: Money; depreciable: Money; accumulated: Money; bookValue: Money
}
export type FaTotals = { count: number; cost: Money; salvage: Money; depreciable: Money; accumulated: Money; bookValue: Money }
export type FaRegisterGroup = { key: string; label: string; rows: FaRegisterRow[]; totals: FaTotals }
export type FaRegister = { at: string; groupBy: FaGroupBy; groups: FaRegisterGroup[]; totals: FaTotals }

export const faDepreciationQuery = z.object({
  from: period, to: period,
  categoryId: z.string().optional(), locationId: z.string().optional(),
}).refine((q) => q.from <= q.to, { message: 'El mes inicial debe ser anterior o igual al final.' })
export type FaDepreciationRow = FaRunLine & { period: string; date: string; entryLabel: string | null }
export type FaDepreciationReport = {
  from: string; to: string; rows: FaDepreciationRow[]
  byPeriod: { period: string; count: number; total: Money }[]
  total: Money
}

export const faReconciliationQuery = z.object({ at: date })
export type FaReconciliationRow = {
  accountId: string; accountCode: string; accountName: string
  kind: 'activo' | 'depreciacion'
  module: Money; ledger: Money; difference: Money
}
export type FaReconciliation = { at: string; rows: FaReconciliationRow[]; withoutAccount: { kind: 'activo' | 'depreciacion'; count: number; amount: Money }[] }
