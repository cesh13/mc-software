import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

// Reference stubs for tables owned by other modules or the platform, only for
// foreign keys and reading a few columns. NOT exported from schema.ts. Read-only.

export const coreEmpresasRef = sqliteTable('core_empresas', {
  id: text('id').primaryKey(),
})

export const coreEmpresaProfileRef = sqliteTable('core_empresa_profile', {
  empresaId: text('empresa_id').primaryKey(),
  nit: text('nit').notNull(),
})

export const coaAccountsRef = sqliteTable('coa_accounts', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isDetail: integer('is_detail', { mode: 'boolean' }).notNull(),
  requiresCostCenter: integer('requires_cost_center', { mode: 'boolean' }).notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})

export const glCostCentersRef = sqliteTable('gl_cost_centers', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  code: text('code').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})
