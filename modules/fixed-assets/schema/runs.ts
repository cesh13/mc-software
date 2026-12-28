import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { glCostCentersRef } from '../refs.js'
import { faAssets } from './assets.js'
import { account, empresa } from './catalogs.js'

// One monthly depreciation run with its entry. Voided, never deleted.
export const faDepreciationRuns = sqliteTable('fa_depreciation_runs', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  period: text('period').notNull(),
  date: text('date').notNull(),
  concept: text('concept').notNull(),
  status: text('status', { enum: ['vigente', 'anulada'] }).notNull(),
  total: text('total').notNull(),
  lineCount: integer('line_count').notNull(),
  // The ledger owns the entry; it is found by source 'activo_fijo' + this run's id.
  entryId: text('entry_id'),
  entryLabel: text('entry_label'),
  legacyKey: text('legacy_key'), // SALFEC|TIPOPAR|NUMERO
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  voidedBy: text('voided_by'),
  voidedAt: text('voided_at'),
  voidReason: text('void_reason'),
}, (t) => [
  uniqueIndex('fa_runs_live_period_uq').on(t.empresaId, t.period).where(sql`status = 'vigente'`),
])

// Legacy MOVDEPRE. Accounts and cost center are the ones used that month (frozen).
export const faDepreciationLines = sqliteTable('fa_depreciation_lines', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => faDepreciationRuns.id),
  assetId: text('asset_id').notNull().references(() => faAssets.id),
  amount: text('amount').notNull(),
  installments: integer('installments').notNull().default(1), // >1 when catching up
  installmentNo: integer('installment_no').notNull(),         // last one covered
  expenseAccountId: account('expense_account_id'),
  accumAccountId: account('accum_account_id'),
  costCenterId: text('cost_center_id').references(() => glCostCentersRef.id),
}, (t) => [
  uniqueIndex('fa_lines_run_asset_uq').on(t.runId, t.assetId),
  index('fa_lines_asset_idx').on(t.assetId),
])
