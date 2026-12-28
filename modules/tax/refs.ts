import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

// Reference stubs for tables owned by the platform and parties: real foreign
// keys and a few columns to read. NOT exported from schema.ts. Read-only.

export const coreEmpresasRef = sqliteTable('core_empresas', {
  id: text('id').primaryKey(),
})

export const coreEmpresaProfileRef = sqliteTable('core_empresa_profile', {
  empresaId: text('empresa_id').primaryKey(),
  nit: text('nit').notNull(),
  nrc: text('nrc').notNull(),
})

export const ptyPartiesRef = sqliteTable('pty_parties', {
  id: text('id').primaryKey(),
})
