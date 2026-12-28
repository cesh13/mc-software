import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

// Stubs of tables owned by others: real foreign keys and a few read-only columns.
// Not exported from schema.ts, so migrations never touch them.
export const coreEmpresasRef = sqliteTable('core_empresas', { id: text('id').primaryKey() })
export const ptyPartiesRef = sqliteTable('pty_parties', { id: text('id').primaryKey() })

export const coaAccountsRef = sqliteTable('coa_accounts', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  isDetail: integer('is_detail', { mode: 'boolean' }).notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})

export const invWarehousesRef = sqliteTable('inv_warehouses', { id: text('id').primaryKey() })

export const invGroupsRef = sqliteTable('inv_groups', {
  id: text('id').primaryKey(),
  inventoryAccountId: text('inventory_account_id'),
  cogsAccountId: text('cogs_account_id'),
})

export const invItemsRef = sqliteTable('inv_items', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  groupId: text('group_id'),
  unit: text('unit').notNull(),
  isService: integer('is_service', { mode: 'boolean' }).notNull(),
  tracksLots: integer('tracks_lots', { mode: 'boolean' }).notNull(),
  inventoryAccountId: text('inventory_account_id'),
  cogsAccountId: text('cogs_account_id'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})
