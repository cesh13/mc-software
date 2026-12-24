import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { glCostCentersRef, ptyPartiesRef } from '../refs.js'
import { account, empresa, faCategories, faCustodians, faLocations } from './catalogs.js'

// Legacy ACTIVO. Accumulated depreciation, book value and the monthly amount are
// always computed from the lines: the legacy stored them and 141 of 143 were wrong.
export const faAssets = sqliteTable('fa_assets', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  categoryId: text('category_id').notNull().references(() => faCategories.id),
  locationId: text('location_id').references(() => faLocations.id),
  custodianId: text('custodian_id').references(() => faCustodians.id),
  costCenterId: text('cost_center_id').references(() => glCostCentersRef.id),
  supplierId: text('supplier_id').references(() => ptyPartiesRef.id),
  model: text('model'),
  serial: text('serial'),
  warranty: text('warranty'),
  notes: text('notes'),
  acquisitionDate: text('acquisition_date').notNull(),
  inServiceDate: text('in_service_date'), // null = acquisition date
  acquisitionCost: text('acquisition_cost').notNull(),
  salvageValue: text('salvage_value').notNull().default('0.00'),
  isDepreciable: integer('is_depreciable', { mode: 'boolean' }).notNull().default(true),
  method: text('method', { enum: ['linea_recta'] }).notNull().default('linea_recta'),
  usefulLifeMonths: integer('useful_life_months'),
  assetAccountId: account('asset_account_id'),
  accumAccountId: account('accum_account_id'),
  expenseAccountId: account('expense_account_id'),
  lossAccountId: account('loss_account_id'),
  // Depreciation taken before this system.
  openingAccumulated: text('opening_accumulated').notNull().default('0.00'),
  openingInstallments: integer('opening_installments').notNull().default(0),
  openingPeriod: text('opening_period'),
  // Point the monthly amount is computed from (opening, or last change of cost/residual/life).
  anchorAccumulated: text('anchor_accumulated').notNull().default('0.00'),
  anchorInstallments: integer('anchor_installments').notNull().default(0),
  // Retired without an entry until disposals exist (MS-46, P25).
  retiredOn: text('retired_on'),
  retiredReason: text('retired_reason'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  legacyKey: text('legacy_key'),
  // Supplier code as it came, when it matches no party.
  legacySupplier: text('legacy_supplier'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  uniqueIndex('fa_assets_empresa_code_uq').on(t.empresaId, t.code),
  index('fa_assets_category_idx').on(t.categoryId),
])
