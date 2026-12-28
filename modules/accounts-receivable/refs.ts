import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

// Stubs of tables owned by others: real foreign keys and a few read-only columns.
// Not exported from schema.ts, so migrations never touch them.
export const coreEmpresasRef = sqliteTable('core_empresas', { id: text('id').primaryKey() })

export const coaAccountsRef = sqliteTable('coa_accounts', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isDetail: integer('is_detail', { mode: 'boolean' }).notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})

export const ptyPartiesRef = sqliteTable('pty_parties', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})
