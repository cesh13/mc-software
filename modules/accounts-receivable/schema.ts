import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { RECEIPT_FORMS } from '@accounting/shared'
import { coaAccountsRef, coreEmpresasRef, ptyPartiesRef } from './refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const party = () => text('party_id').notNull().references(() => ptyPartiesRef.id)
const account = (name: string) => text(name).references(() => coaAccountsRef.id)

// Legacy vendedores.
export const arSalespeople = sqliteTable('ar_salespeople', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('ar_salespeople_code_uq').on(t.empresaId, t.code)])

// Credit terms of a customer (the credit part of legacy CCCLI01).
export const arCustomerTerms = sqliteTable('ar_customer_terms', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  partyId: party(),
  creditLimit: text('credit_limit'), // null = no limit
  creditDays: integer('credit_days').notNull().default(0),
  salespersonId: text('salesperson_id').references(() => arSalespeople.id),
  accountId: account('account_id'), // null = default control account
  priceListId: text('price_list_id'), // sal_price_lists
  isExempt: integer('is_exempt', { mode: 'boolean' }).notNull().default(false),
  isSuspended: integer('is_suspended', { mode: 'boolean' }).notNull().default(false),
  notes: text('notes'),
  updatedAt: text('updated_at').notNull(),
}, (t) => [uniqueIndex('ar_customer_terms_party_uq').on(t.empresaId, t.partyId)])

// What customers owe (invoice, debit_note, charge) and documents in their favour
// (credit_note, credit). Balances are always calculated, never stored.
export const arDocuments = sqliteTable('ar_documents', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  kind: text('kind', { enum: ['invoice', 'debit_note', 'credit_note', 'charge', 'credit'] }).notNull(),
  source: text('source', { enum: ['ventas', 'manual', 'importado'] }).notNull(),
  sourceRef: text('source_ref'),
  taxKind: text('tax_kind'),
  partyId: party(),
  number: text('number').notNull(),
  date: text('date').notNull(),
  dueDate: text('due_date'),
  total: text('total').notNull(),
  concept: text('concept'),
  salespersonId: text('salesperson_id').references(() => arSalespeople.id),
  counterAccountId: account('counter_account_id'),
  entryId: text('entry_id'),
  status: text('status', { enum: ['vigente', 'anulado'] }).notNull().default('vigente'),
  voidedOn: text('voided_on'),
  voidReason: text('void_reason'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  uniqueIndex('ar_documents_source_live_uq').on(t.empresaId, t.source, t.sourceRef).where(sql`status = 'vigente' and source_ref is not null`),
  index('ar_documents_party_idx').on(t.empresaId, t.partyId, t.date),
])

// Deposit of cash and checks at the bank (legacy remesa / liquidación).
export const arDeposits = sqliteTable('ar_deposits', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  number: text('number').notNull(),
  date: text('date').notNull(),
  accountId: text('account_id').notNull().references(() => coaAccountsRef.id),
  collectorId: text('collector_id').references(() => arSalespeople.id),
  reference: text('reference'),
  cash: text('cash').notNull(),
  checks: text('checks').notNull(),
  total: text('total').notNull(),
  status: text('status', { enum: ['vigente', 'anulado'] }).notNull().default('vigente'),
  voidReason: text('void_reason'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
}, (t) => [uniqueIndex('ar_deposits_number_uq').on(t.empresaId, t.number)])

export const arReceipts = sqliteTable('ar_receipts', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  number: text('number').notNull(),
  clientRef: text('client_ref'),
  // 'ventas': created by a cash sale, undone with it.
  source: text('source', { enum: ['ventas', 'importado'] }),
  sourceRef: text('source_ref'),
  partyId: party(),
  date: text('date').notNull(),
  form: text('form', { enum: RECEIPT_FORMS }).notNull(),
  amount: text('amount').notNull(),
  // Account debited when it was received.
  accountId: text('account_id').notNull().references(() => coaAccountsRef.id),
  customerAccountId: text('customer_account_id').notNull().references(() => coaAccountsRef.id),
  bank: text('bank'),
  checkNumber: text('check_number'),
  checkDate: text('check_date'),
  checkStatus: text('check_status', { enum: ['cartera', 'depositado', 'rechazado'] }),
  depositId: text('deposit_id').references(() => arDeposits.id),
  collectorId: text('collector_id').references(() => arSalespeople.id),
  reference: text('reference'),
  notes: text('notes'),
  status: text('status', { enum: ['vigente', 'anulado'] }).notNull().default('vigente'),
  // Day it stopped counting: voided, or its check bounced.
  voidedOn: text('voided_on'),
  voidReason: text('void_reason'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  uniqueIndex('ar_receipts_number_uq').on(t.empresaId, t.number),
  uniqueIndex('ar_receipts_client_ref_uq').on(t.empresaId, t.clientRef),
  index('ar_receipts_party_idx').on(t.empresaId, t.partyId, t.date),
])

// Part of a receipt or of a credit document used to pay a document.
export const arApplications = sqliteTable('ar_applications', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  documentId: text('document_id').notNull().references(() => arDocuments.id),
  receiptId: text('receipt_id').references(() => arReceipts.id),
  creditId: text('credit_id').references(() => arDocuments.id),
  amount: text('amount').notNull(),
  date: text('date').notNull(),
  // Undone on this day; the row stays as history.
  reversedOn: text('reversed_on'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
}, (t) => [
  index('ar_applications_document_idx').on(t.documentId),
  index('ar_applications_receipt_idx').on(t.receiptId),
  index('ar_applications_credit_idx').on(t.creditId),
])

export default { arSalespeople, arCustomerTerms, arDocuments, arDeposits, arReceipts, arApplications }
