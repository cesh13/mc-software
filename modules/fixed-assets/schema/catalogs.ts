import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { coaAccountsRef, coreEmpresasRef } from '../refs.js'

export const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
export const account = (name: string) => text(name).references(() => coaAccountsRef.id)
const active = () => integer('is_active', { mode: 'boolean' }).notNull().default(true)

// Legacy CLASIFI, plus default accounts and life for the assets of the category.
export const faCategories = sqliteTable('fa_categories', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  assetAccountId: account('asset_account_id'),
  accumAccountId: account('accum_account_id'),
  expenseAccountId: account('expense_account_id'),
  lossAccountId: account('loss_account_id'),
  defaultLifeMonths: integer('default_life_months'),
  isActive: active(),
  legacyKey: text('legacy_key'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('fa_categories_empresa_code_uq').on(t.empresaId, t.code)])

// Legacy CCOSTOa: where the asset is. Not the ledger's cost centers.
export const faLocations = sqliteTable('fa_locations', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  notes: text('notes'),
  isActive: active(),
  legacyKey: text('legacy_key'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('fa_locations_empresa_code_uq').on(t.empresaId, t.code)])

// Legacy EMPLEADO of AFIJO64: who answers for the asset. Not the payroll.
export const faCustodians = sqliteTable('fa_custodians', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  address: text('address'),
  phone: text('phone'),
  notes: text('notes'),
  // Future link to payroll (pay_employees).
  employeeId: text('employee_id'),
  isActive: active(),
  legacyKey: text('legacy_key'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('fa_custodians_empresa_code_uq').on(t.empresaId, t.code)])
