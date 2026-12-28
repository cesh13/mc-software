import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { STATEMENT_KINDS, type StatementLine } from '@accounting/shared'
import { coreEmpresasRef } from '../refs.js'

// Income statement templates (legacy ESTADO01/02/03 and ESTADO04). The lines
// are one document, always read and written whole and validated with
// `statementTemplateInput`; accounts are kept by id.
export const glStatementTemplates = sqliteTable(
  'gl_statement_templates',
  {
    id: text('id').primaryKey(),
    empresaId: text('empresa_id')
      .notNull()
      .references(() => coreEmpresasRef.id),
    name: text('name').notNull(),
    kind: text('kind', { enum: STATEMENT_KINDS }).notNull(),
    lines: text('lines', { mode: 'json' }).$type<StatementLine[]>().notNull(),
    baseKey: text('base_key'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('gl_statement_templates_empresa_idx').on(t.empresaId, t.isActive)],
)
