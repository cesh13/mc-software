import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

// Reference stubs for tables owned by other modules: only for real foreign keys
// and to read a few columns. NOT exported from schema.ts, so drizzle-kit never
// creates or alters these tables from here. Read-only.
export const coreEmpresasRef = sqliteTable('core_empresas', { id: text('id').primaryKey() })
export const coaAccountsRef = sqliteTable('coa_accounts', {
  id: text('id').primaryKey(), code: text('code').notNull(), name: text('name').notNull(),
})
export const glEntryTypesRef = sqliteTable('gl_entry_types', {
  id: text('id').primaryKey(), empresaId: text('empresa_id').notNull(),
})
export const ptyPartiesRef = sqliteTable('pty_parties', {
  id: text('id').primaryKey(), code: text('code').notNull(), name: text('name').notNull(),
})
