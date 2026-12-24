import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

// Stub of a platform table, only to declare foreign keys. Not exported from schema.ts.
export const coreEmpresasRef = sqliteTable('core_empresas', { id: text('id').primaryKey() })
