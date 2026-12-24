import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { BNK_DIRECTIONS, BNK_TYPE_KINDS } from '@accounting/shared'
import { coaAccountsRef, coreEmpresasRef, ptyPartiesRef } from '../refs.js'
import { bnkAccounts, bnkTransactionTypes } from './catalogs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)

// 'bancos' owns its entry; 'enlazado' explains a ledger line another module or a
// person posted; 'importado' comes from the legacy system.
export const BNK_ORIGINS = ['bancos', 'enlazado', 'importado'] as const

// A bank movement (legacy MOVBAN): cheque, remesa, nota, transferencia. Voided, never deleted.
export const bnkDocuments = sqliteTable('bnk_documents', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  accountId: text('account_id').notNull().references(() => bnkAccounts.id),
  typeId: text('type_id').notNull().references(() => bnkTransactionTypes.id),
  // Frozen from the type when issued.
  kind: text('kind', { enum: BNK_TYPE_KINDS }).notNull(),
  direction: text('direction', { enum: BNK_DIRECTIONS }).notNull(),
  number: text('number').notNull(),
  // Number without leading zeros, for uniqueness ('000123' and '123' are the same cheque).
  numberKey: text('number_key').notNull(),
  date: text('date').notNull(),
  period: text('period').notNull(),
  amount: text('amount').notNull(),
  liofAmount: text('liof_amount').notNull(),
  payeeName: text('payee_name'),
  concept: text('concept').notNull(),
  partyId: text('party_id').references(() => ptyPartiesRef.id),
  destAccountId: text('dest_account_id').references(() => bnkAccounts.id),
  postDatedFor: text('post_dated_for'),
  status: text('status', { enum: ['issued', 'voided'] }).notNull(),
  voidReason: text('void_reason'),
  voidedAt: text('voided_at'),
  voidedBy: text('voided_by'),
  // Voided after its month was closed: it counts until this day.
  reversedOn: text('reversed_on'),
  origin: text('origin', { enum: BNK_ORIGINS }).notNull(),
  glEntryId: text('gl_entry_id'),
  ownsEntry: integer('owns_entry', { mode: 'boolean' }).notNull(),
  glLineId: text('gl_line_id'),
  // Status of the physical cheque (MS-35); only the importer fills them today.
  printedAt: text('printed_at'),
  signedOn: text('signed_on'),
  deliveredOn: text('delivered_on'),
  receivedBy: text('received_by'),
  cashed: integer('cashed', { mode: 'boolean' }).notNull().default(false),
  legacyKey: text('legacy_key'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  // A cheque number is used once per account, even when voided.
  uniqueIndex('bnk_documents_check_uq').on(t.accountId, t.numberKey).where(sql`kind = 'check'`),
  uniqueIndex('bnk_documents_number_uq').on(t.accountId, t.typeId, t.period, t.numberKey)
    .where(sql`kind <> 'check' and status = 'issued'`),
  uniqueIndex('bnk_documents_line_uq').on(t.glLineId).where(sql`gl_line_id is not null and status = 'issued'`),
  index('bnk_documents_empresa_date_idx').on(t.empresaId, t.date),
  index('bnk_documents_account_date_idx').on(t.accountId, t.date),
  index('bnk_documents_dest_idx').on(t.destAccountId, t.date),
  index('bnk_documents_entry_idx').on(t.glEntryId),
])

// Counterpart lines as captured. The full entry is read from the ledger.
export const bnkDocumentLines = sqliteTable('bnk_document_lines', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => bnkDocuments.id),
  lineNo: integer('line_no').notNull(),
  accountId: text('account_id').notNull().references(() => coaAccountsRef.id),
  costCenterId: text('cost_center_id'),
  detail: text('detail').notNull(),
  debit: text('debit').notNull(),
  credit: text('credit').notNull(),
}, (t) => [uniqueIndex('bnk_document_lines_uq').on(t.documentId, t.lineNo)])

// Legacy CONCILIA: the statement of one account and month.
export const bnkReconciliations = sqliteTable('bnk_reconciliations', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  accountId: text('account_id').notNull().references(() => bnkAccounts.id),
  period: text('period').notNull(),
  statementBalance: text('statement_balance').notNull(),
  preparedBy: text('prepared_by'),
  reviewedBy: text('reviewed_by'),
  approvedBy: text('approved_by'),
  status: text('status', { enum: ['open', 'closed'] }).notNull(),
  closedAt: text('closed_at'),
  closedBy: text('closed_by'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('bnk_reconciliations_uq').on(t.accountId, t.period)])

// A movement seen by the bank in that month. A transfer between own accounts can
// be marked once in each of the two accounts.
export const bnkReconciliationItems = sqliteTable('bnk_reconciliation_items', {
  id: text('id').primaryKey(),
  reconciliationId: text('reconciliation_id').notNull().references(() => bnkReconciliations.id),
  accountId: text('account_id').notNull().references(() => bnkAccounts.id),
  documentId: text('document_id').notNull().references(() => bnkDocuments.id),
}, (t) => [
  uniqueIndex('bnk_reconciliation_items_uq').on(t.accountId, t.documentId),
  index('bnk_reconciliation_items_rec_idx').on(t.reconciliationId),
])
