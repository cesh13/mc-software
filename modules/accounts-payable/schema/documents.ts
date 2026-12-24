import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { AP_EFFECTS } from '@accounting/shared'
import { coaAccountsRef, coreEmpresasRef, ptyPartiesRef } from '../refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const stamps = () => ({ createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull() })
// Voided, never deleted. `reversedOn`: voided after its month was closed, so it counts until that day.
const voiding = () => ({
  status: text('status', { enum: ['open', 'voided'] }).notNull(),
  voidReason: text('void_reason'),
  voidedAt: text('voided_at'),
  voidedBy: text('voided_by'),
  reversedOn: text('reversed_on'),
})

// What a supplier adds to a party (legacy PROVEDOR.CUENTA, DIASCRED…).
export const apSupplierTerms = sqliteTable('ap_supplier_terms', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  partyId: text('party_id').notNull().references(() => ptyPartiesRef.id),
  accountId: text('account_id').references(() => coaAccountsRef.id),
  expenseAccountId: text('expense_account_id').references(() => coaAccountsRef.id),
  creditDays: integer('credit_days').notNull().default(0),
  bankAccount: text('bank_account'),
  ...stamps(),
}, (t) => [uniqueIndex('ap_supplier_terms_party_uq').on(t.empresaId, t.partyId)])

// Legacy TIPOCOM.
export const apDocumentTypes = sqliteTable('ap_document_types', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  effect: text('effect', { enum: AP_EFFECTS }).notNull(),
  isNote: integer('is_note', { mode: 'boolean' }).notNull().default(false),
  dteType: text('dte_type'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  ...stamps(),
}, (t) => [uniqueIndex('ap_document_types_empresa_code_uq').on(t.empresaId, t.code)])

// One entry for one or many documents (legacy "Generar provisión").
export const apProvisions = sqliteTable('ap_provisions', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  number: text('number').notNull(),
  date: text('date').notNull(),
  concept: text('concept').notNull(),
  glEntryId: text('gl_entry_id'),
  ...voiding(),
  legacyKey: text('legacy_key'),
  createdBy: text('created_by').notNull(),
  ...stamps(),
}, (t) => [uniqueIndex('ap_provisions_empresa_number_uq').on(t.empresaId, t.number)])

// Purchase document or note (legacy MOVCOM). Its balance is never stored.
export const apDocuments = sqliteTable('ap_documents', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  partyId: text('party_id').notNull().references(() => ptyPartiesRef.id),
  typeId: text('type_id').notNull().references(() => apDocumentTypes.id),
  // Frozen from the type when captured.
  effect: text('effect', { enum: AP_EFFECTS }).notNull(),
  isNote: integer('is_note', { mode: 'boolean' }).notNull(),
  number: text('number').notNull(),
  numberKey: text('number_key').notNull(),
  appliesToId: text('applies_to_id'),
  issueDate: text('issue_date').notNull(),
  receivedDate: text('received_date').notNull(),
  dueDate: text('due_date').notNull(),
  taxPeriod: text('tax_period'),
  taxable: text('taxable').notNull(),
  exempt: text('exempt').notNull(),
  vat: text('vat').notNull(),
  vatWithheld: text('vat_withheld').notNull(),
  vatPerceived: text('vat_perceived').notNull(),
  incomeTax: text('income_tax').notNull(),
  otherCharge: text('other_charge').notNull(),
  total: text('total').notNull(),
  orderNo: text('order_no'),
  withholdingNo: text('withholding_no'),
  notes: text('notes'),
  generationCode: text('generation_code'),
  controlNo: text('control_no'),
  seal: text('seal'),
  // Account of the debt, frozen by its first posting or payment.
  payableAccountId: text('payable_account_id').references(() => coaAccountsRef.id),
  provisionId: text('provision_id').references(() => apProvisions.id),
  isOpening: integer('is_opening', { mode: 'boolean' }).notNull().default(false),
  ...voiding(),
  legacyKey: text('legacy_key'),
  createdBy: text('created_by').notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex('ap_documents_number_uq').on(t.empresaId, t.partyId, t.typeId, t.numberKey).where(sql`status = 'open'`),
  index('ap_documents_received_idx').on(t.empresaId, t.receivedDate),
  index('ap_documents_party_idx').on(t.partyId),
  index('ap_documents_applies_idx').on(t.appliesToId),
  index('ap_documents_provision_idx').on(t.provisionId),
])

export const apCostLines = sqliteTable('ap_cost_lines', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => apDocuments.id),
  lineNo: integer('line_no').notNull(),
  accountId: text('account_id').notNull().references(() => coaAccountsRef.id),
  costCenterId: text('cost_center_id'),
  detail: text('detail').notNull(),
  amount: text('amount').notNull(),
}, (t) => [uniqueIndex('ap_cost_lines_uq').on(t.documentId, t.lineNo)])

// Goods received; the movement itself belongs to inventory (contract `stock`).
export const apStockLines = sqliteTable('ap_stock_lines', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => apDocuments.id),
  lineNo: integer('line_no').notNull(),
  itemId: text('item_id').notNull(),
  warehouseId: text('warehouse_id').notNull(),
  quantity: text('quantity').notNull(),
  total: text('total').notNull(),
  lotNo: text('lot_no'),
  expiresOn: text('expires_on'),
}, (t) => [uniqueIndex('ap_stock_lines_uq').on(t.documentId, t.lineNo)])

// Payment of one or many documents (legacy MOVQUE). 'bank' ones belong to a bank document.
export const apPayments = sqliteTable('ap_payments', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  partyId: text('party_id').notNull().references(() => ptyPartiesRef.id),
  date: text('date').notNull(),
  reference: text('reference').notNull(),
  source: text('source', { enum: ['bank', 'manual'] }).notNull(),
  bankDocumentId: text('bank_document_id'),
  counterAccountId: text('counter_account_id').references(() => coaAccountsRef.id),
  reason: text('reason'),
  glEntryId: text('gl_entry_id'),
  ...voiding(),
  legacyKey: text('legacy_key'),
  createdBy: text('created_by').notNull(),
  ...stamps(),
}, (t) => [
  uniqueIndex('ap_payments_bank_live_uq').on(t.bankDocumentId).where(sql`status = 'open' and bank_document_id is not null`),
  index('ap_payments_party_idx').on(t.empresaId, t.partyId),
])

export const apPaymentApplications = sqliteTable('ap_payment_applications', {
  id: text('id').primaryKey(),
  paymentId: text('payment_id').notNull().references(() => apPayments.id),
  documentId: text('document_id').notNull().references(() => apDocuments.id),
  amount: text('amount').notNull(),
}, (t) => [
  uniqueIndex('ap_payment_applications_uq').on(t.paymentId, t.documentId),
  index('ap_payment_applications_doc_idx').on(t.documentId),
])

// Receipt given to the supplier with the day of payment (legacy QUEDAN).
export const apQuedans = sqliteTable('ap_quedans', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  number: text('number').notNull(),
  partyId: text('party_id').notNull().references(() => ptyPartiesRef.id),
  date: text('date').notNull(),
  payOn: text('pay_on').notNull(),
  notes: text('notes'),
  ...voiding(),
  legacyKey: text('legacy_key'),
  createdBy: text('created_by').notNull(),
  ...stamps(),
}, (t) => [uniqueIndex('ap_quedans_empresa_number_uq').on(t.empresaId, t.number)])

export const apQuedanDocuments = sqliteTable('ap_quedan_documents', {
  id: text('id').primaryKey(),
  quedanId: text('quedan_id').notNull().references(() => apQuedans.id),
  documentId: text('document_id').notNull().references(() => apDocuments.id),
}, (t) => [uniqueIndex('ap_quedan_documents_uq').on(t.quedanId, t.documentId)])
