import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { CREDIT_REASONS, LINE_TAXES, SALE_CONDITIONS, SALE_TYPES } from '@accounting/shared'
import { coaAccountsRef, coreEmpresasRef, invItemsRef, invWarehousesRef, ptyPartiesRef } from './refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const active = () => integer('is_active', { mode: 'boolean' }).notNull().default(true)
const stamps = { createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull() }
const money = (name: string) => text(name).notNull().default('0.00')

// Numbering of one document type; the counter lives in core_sequences.
export const salSeries = sqliteTable('sal_series', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  type: text('type', { enum: SALE_TYPES }).notNull(),
  prefix: text('prefix').notNull().default(''),
  establishmentId: text('establishment_id'), // dte_establishments (optional module)
  isActive: active(),
  ...stamps,
}, (t) => [uniqueIndex('sal_series_code_uq').on(t.empresaId, t.code)])

// Selling data of a product. Inventory keeps the product itself.
export const salItemSettings = sqliteTable('sal_item_settings', {
  itemId: text('item_id').primaryKey().references(() => invItemsRef.id),
  empresaId: empresa(),
  salesAccountId: text('sales_account_id').references(() => coaAccountsRef.id), // null = the one of the document type
  tax: text('tax', { enum: LINE_TAXES }).notNull().default('gravado'),
  unitCode: text('unit_code').notNull().default('59'), // CAT-014
  price: text('price'), // general price, without VAT
  updatedAt: text('updated_at').notNull(),
})

export const salPriceLists = sqliteTable('sal_price_lists', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: active(),
  ...stamps,
}, (t) => [uniqueIndex('sal_price_lists_code_uq').on(t.empresaId, t.code)])

// Price without VAT from a date on; the newest one in force applies.
export const salPrices = sqliteTable('sal_prices', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  listId: text('list_id').notNull().references(() => salPriceLists.id),
  itemId: text('item_id').notNull().references(() => invItemsRef.id),
  price: text('price').notNull(),
  validFrom: text('valid_from').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
}, (t) => [uniqueIndex('sal_prices_uq').on(t.listId, t.itemId, t.validFrom)])

// Invoices and notes. Issued when saved; corrected by a note or voided, never edited.
export const salDocuments = sqliteTable('sal_documents', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  seriesId: text('series_id').notNull().references(() => salSeries.id),
  type: text('type', { enum: SALE_TYPES }).notNull(),
  number: text('number').notNull(),
  clientRef: text('client_ref'),
  date: text('date').notNull(),
  time: text('time').notNull(),
  partyId: text('party_id').references(() => ptyPartiesRef.id),
  customerName: text('customer_name').notNull(),
  // JSON SaleCustomer: the customer as it was when issued.
  customer: text('customer').notNull(),
  condition: text('condition', { enum: SALE_CONDITIONS }).notNull(),
  dueDate: text('due_date'),
  paymentCode: text('payment_code').notNull().default('01'),
  paymentRef: text('payment_ref'),
  warehouseId: text('warehouse_id').references(() => invWarehousesRef.id),
  salespersonId: text('salesperson_id'), // ar_salespeople (optional module)
  purchaseOrder: text('purchase_order'),
  originalId: text('original_id'),
  reason: text('reason', { enum: CREDIT_REASONS }),
  notes: text('notes'),
  // JSON SaleValues['export'], to rebuild a document Hacienda rejected.
  exportData: text('export_data'),
  discount: money('discount'),
  taxable: money('taxable'),
  exempt: money('exempt'),
  nonSubject: money('non_subject'),
  vat: money('vat'),
  vatWithheld: money('vat_withheld'),
  vatPerceived: money('vat_perceived'),
  freight: money('freight'),
  insurance: money('insurance'),
  total: money('total'),
  totalCost: money('total_cost'),
  // Rate used, so notes reverse exactly what was charged.
  vatRate: text('vat_rate').notNull(),
  entryId: text('entry_id'),
  status: text('status', { enum: ['emitido', 'anulado'] }).notNull().default('emitido'),
  voidReason: text('void_reason'),
  voidedAt: text('voided_at'),
  voidedBy: text('voided_by'),
  createdBy: text('created_by').notNull(),
  ...stamps,
}, (t) => [
  uniqueIndex('sal_documents_number_uq').on(t.empresaId, t.seriesId, t.number),
  uniqueIndex('sal_documents_client_ref_uq').on(t.empresaId, t.clientRef),
  index('sal_documents_date_idx').on(t.empresaId, t.date),
  index('sal_documents_party_idx').on(t.empresaId, t.partyId),
  index('sal_documents_original_idx').on(t.originalId),
])

export const salLines = sqliteTable('sal_lines', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  documentId: text('document_id').notNull().references(() => salDocuments.id),
  lineNo: integer('line_no').notNull(),
  itemId: text('item_id').references(() => invItemsRef.id),
  code: text('code'),
  description: text('description').notNull(),
  unitCode: text('unit_code').notNull(),
  isService: integer('is_service', { mode: 'boolean' }).notNull().default(false),
  quantity: text('quantity').notNull(),
  // As priced: with VAT on a factura, without it on the others.
  unitPrice: text('unit_price').notNull(),
  discountPct: text('discount_pct').notNull().default('0'),
  discount: money('discount'),
  amount: money('amount'),
  vat: money('vat'),
  tax: text('tax', { enum: LINE_TAXES }).notNull(),
  lotNo: text('lot_no'),
  originalLineId: text('original_line_id'),
  stockMovementId: text('stock_movement_id'),
  unitCost: text('unit_cost'),
  totalCost: text('total_cost'),
}, (t) => [
  uniqueIndex('sal_lines_document_line_uq').on(t.documentId, t.lineNo),
  index('sal_lines_item_idx').on(t.empresaId, t.itemId),
  index('sal_lines_original_idx').on(t.originalLineId),
])

export default { salSeries, salItemSettings, salPriceLists, salPrices, salDocuments, salLines }
