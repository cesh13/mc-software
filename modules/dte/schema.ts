import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { DTE_ENVIRONMENTS, DTE_STATES, DTE_TYPES } from '@accounting/shared'
import { coreEmpresasRef } from './refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)

// Establishment and point of sale as registered with Hacienda.
export const dteEstablishments = sqliteTable('dte_establishments', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  name: text('name').notNull(),
  code: text('code').notNull(), // M001
  pos: text('pos').notNull(), // P001
  // Null = those of the empresa's fiscal card.
  phone: text('phone'),
  address: text('address'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('dte_establishments_code_uq').on(t.empresaId, t.code, t.pos)])

// One electronic document; also the sending queue. The control number and the
// generation code are assigned once and never change.
export const dteDocuments = sqliteTable('dte_documents', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  source: text('source').notNull(),
  sourceRef: text('source_ref').notNull(),
  type: text('type', { enum: DTE_TYPES }).notNull(),
  environment: text('environment', { enum: DTE_ENVIRONMENTS }).notNull(),
  establishmentId: text('establishment_id').notNull().references(() => dteEstablishments.id),
  controlNo: text('control_no').notNull(),
  generationCode: text('generation_code').notNull(),
  issueDate: text('issue_date').notNull(),
  issueYear: text('issue_year').notNull(),
  issueTime: text('issue_time').notNull(),
  receptorName: text('receptor_name'),
  total: text('total').notNull(),
  vat: text('vat').notNull(),
  state: text('state', { enum: DTE_STATES }).notNull(),
  requestHash: text('request_hash').notNull(),
  json: text('json').notNull(),
  signed: text('signed'),
  seal: text('seal'),
  acceptedAt: text('accepted_at'),
  rejectCode: text('reject_code'),
  rejectMessage: text('reject_message'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: text('next_attempt_at'),
  contingencyId: text('contingency_id').references(() => dteContingencies.id),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  uniqueIndex('dte_documents_source_uq').on(t.empresaId, t.source, t.sourceRef),
  uniqueIndex('dte_documents_code_uq').on(t.generationCode),
  // Control numbers start again every January.
  uniqueIndex('dte_documents_control_uq').on(t.empresaId, t.environment, t.issueYear, t.controlNo),
  index('dte_documents_state_idx').on(t.empresaId, t.state),
  index('dte_documents_date_idx').on(t.empresaId, t.issueDate),
])

// Every exchange with Hacienda. Never holds credentials.
export const dteAttempts = sqliteTable('dte_attempts', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  documentId: text('document_id').references(() => dteDocuments.id),
  contingencyId: text('contingency_id').references(() => dteContingencies.id),
  action: text('action', { enum: ['envio', 'consulta', 'invalidacion', 'contingencia'] }).notNull(),
  outcome: text('outcome', { enum: ['aceptado', 'rechazado', 'sin_respuesta', 'no_existe', 'error'] }).notNull(),
  code: text('code'),
  message: text('message'),
  response: text('response'),
  at: text('at').notNull(),
}, (t) => [index('dte_attempts_document_idx').on(t.documentId, t.at)])

export const dteInvalidations = sqliteTable('dte_invalidations', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  documentId: text('document_id').notNull().references(() => dteDocuments.id),
  generationCode: text('generation_code').notNull(),
  kind: text('kind').notNull(),
  reason: text('reason').notNull(),
  replacementId: text('replacement_id').references(() => dteDocuments.id),
  json: text('json').notNull(),
  state: text('state', { enum: ['pendiente', 'aceptada', 'rechazada'] }).notNull(),
  seal: text('seal'),
  message: text('message'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [index('dte_invalidations_document_idx').on(t.documentId)])

// A contingency period of one establishment and its event.
export const dteContingencies = sqliteTable('dte_contingencies', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  establishmentId: text('establishment_id').notNull().references(() => dteEstablishments.id),
  type: text('type').notNull(),
  reason: text('reason').notNull(),
  startedAt: text('started_at').notNull(),
  endedAt: text('ended_at'),
  state: text('state', { enum: ['abierta', 'por_reportar', 'reportada', 'rechazada', 'sin_documentos'] }).notNull(),
  seal: text('seal'),
  message: text('message'),
  createdBy: text('created_by').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('dte_contingencies_open_uq').on(t.empresaId, t.establishmentId).where(sql`state = 'abierta'`)])

export default { dteEstablishments, dteDocuments, dteAttempts, dteInvalidations, dteContingencies }
