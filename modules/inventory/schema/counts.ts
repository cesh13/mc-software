import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { INV_COUNT_STATUSES } from '@accounting/shared'
import { coreEmpresasRef } from '../refs.js'
import { invGroups, invItems, invWarehouses } from './catalogs.js'
import { invDocuments } from './movements.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)

// A physical count of one warehouse at a date (legacy "Inventario Físico"). Approving
// it creates the entrada (surplus) and the salida (shortage) that adjust the stock.
export const invCountSessions = sqliteTable('inv_count_sessions', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  number: text('number').notNull(),
  date: text('date').notNull(),
  warehouseId: text('warehouse_id').notNull().references(() => invWarehouses.id),
  groupId: text('group_id').references(() => invGroups.id), // null = every group
  notes: text('notes'),
  status: text('status', { enum: INV_COUNT_STATUSES }).notNull(),
  inDocumentId: text('in_document_id').references(() => invDocuments.id),
  outDocumentId: text('out_document_id').references(() => invDocuments.id),
  approvedAt: text('approved_at'),
  approvedBy: text('approved_by'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  uniqueIndex('inv_count_sessions_empresa_number_uq').on(t.empresaId, t.number),
  index('inv_count_sessions_empresa_date_idx').on(t.empresaId, t.date),
])

// One product (and lot) to count. A null counted_qty was not counted.
export const invCountLines = sqliteTable('inv_count_lines', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  sessionId: text('session_id').notNull().references(() => invCountSessions.id),
  lineNo: integer('line_no').notNull(),
  itemId: text('item_id').notNull().references(() => invItems.id),
  lotNo: text('lot_no'),
  expiresOn: text('expires_on'),
  countedQty: text('counted_qty'),
  systemQty: text('system_qty'), // set on approval
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('inv_count_lines_session_line_uq').on(t.sessionId, t.lineNo)])
