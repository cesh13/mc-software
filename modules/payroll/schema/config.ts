import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { CONCEPT_KINDS } from '@accounting/shared'
import { coaAccountsRef, coreEmpresasRef, glCostCentersRef } from '../refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const flag = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false)

// Legal parameters by effective date (legacy CONFIG.MEM). `value` is JSON checked
// with PARAM_SCHEMAS[kind]. Runs keep a copy of the values they used.
export const payParamSets = sqliteTable('pay_param_sets', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  kind: text('kind').notNull(),
  effectiveFrom: text('effective_from').notNull(),
  value: text('value').notNull(),
  source: text('source').notNull().default(''),
  isConfirmed: flag('is_confirmed'),
  confirmedBy: text('confirmed_by'),
  confirmedAt: text('confirmed_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('pay_param_sets_uq').on(t.empresaId, t.kind, t.effectiveFrom)])

// Legacy TIPOING and NOMDESC. system_key marks the ones the calculation writes.
export const payConcepts = sqliteTable('pay_concepts', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  kind: text('kind', { enum: CONCEPT_KINDS }).notNull(),
  systemKey: text('system_key'),
  affectsIsss: flag('affects_isss'),
  affectsPension: flag('affects_pension'),
  affectsTax: flag('affects_tax'),
  sort: integer('sort').notNull().default(500),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  uniqueIndex('pay_concepts_empresa_code_uq').on(t.empresaId, t.code),
  uniqueIndex('pay_concepts_empresa_system_uq').on(t.empresaId, t.systemKey),
])

// Accounts by concept; a row with a cost center overrides the general one.
// Ingreso uses debit, descuento uses credit, patronal uses both.
export const payConceptAccounts = sqliteTable('pay_concept_accounts', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  conceptId: text('concept_id').notNull().references(() => payConcepts.id),
  costCenterId: text('cost_center_id').references(() => glCostCentersRef.id),
  debitAccountId: text('debit_account_id').references(() => coaAccountsRef.id),
  creditAccountId: text('credit_account_id').references(() => coaAccountsRef.id),
  updatedAt: text('updated_at').notNull(),
}, (t) => [index('pay_concept_accounts_concept_idx').on(t.conceptId)])

// One row per generated file: what, when, by whom and its hash. Never the content.
export const payExportFiles = sqliteTable('pay_export_files', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  kind: text('kind').notNull(),
  period: text('period').notNull(),
  layoutVersion: text('layout_version').notNull(),
  rowCount: integer('row_count').notNull(),
  sha256: text('sha256').notNull(),
  generatedBy: text('generated_by').notNull(),
  generatedAt: text('generated_at').notNull(),
}, (t) => [index('pay_export_files_empresa_idx').on(t.empresaId, t.generatedAt)])
