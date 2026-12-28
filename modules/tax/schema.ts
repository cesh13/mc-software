import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { TAX_BOOKS, TAX_ENTRY_SOURCES } from '@accounting/shared'
import { coreEmpresasRef, ptyPartiesRef } from './refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const amount = (name: string) => text(name).notNull().default('0.00')

// One line of a VAT book (legacy COMPRAS, IVAFIS, ivafac, RENTAT). Amounts are
// always positive; the document type gives the sign. Which columns each book
// uses: TAX_AMOUNTS in @accounting/shared. Voided, never deleted.
export const taxEntries = sqliteTable('tax_entries', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  book: text('book', { enum: TAX_BOOKS }).notNull(),
  period: text('period').notNull(),
  documentDate: text('document_date').notNull(),
  documentTypeCode: text('document_type_code').notNull(),
  documentClass: text('document_class', { enum: ['1', '2', '3', '4'] }).notNull(),
  number: text('number').notNull(),
  numberTo: text('number_to'),
  resolution: text('resolution'),
  series: text('series'),
  // Snapshot of the third party when registered; the link is optional.
  partyId: text('party_id').references(() => ptyPartiesRef.id),
  partyName: text('party_name'),
  partyNrc: text('party_nrc'),
  partyNit: text('party_nit'),
  partyDui: text('party_dui'),

  internalExempt: amount('internal_exempt'),
  internmentExempt: amount('internment_exempt'),
  importExempt: amount('import_exempt'),
  internalTaxable: amount('internal_taxable'),
  internmentTaxable: amount('internment_taxable'),
  importTaxable: amount('import_taxable'),
  importServices: amount('import_services'),
  internalVat: amount('internal_vat'),
  importVat: amount('import_vat'),
  vatPerceived: amount('vat_perceived'),
  vatWithheld: amount('vat_withheld'),
  vatAdvance: amount('vat_advance'),
  vatWithheldFull: amount('vat_withheld_full'),
  cotrans: amount('cotrans'),
  fovial: amount('fovial'),
  otherTaxes: amount('other_taxes'),
  excludedAmount: amount('excluded_amount'),
  excludedVat: amount('excluded_vat'),
  incomeBase: amount('income_base'),
  incomeTaxWithheld: amount('income_tax_withheld'),
  exempt: amount('exempt'),
  exemptNonProportional: amount('exempt_non_proportional'),
  nonSubject: amount('non_subject'),
  taxable: amount('taxable'),
  taxableGross: amount('taxable_gross'),
  vat: amount('vat'),
  thirdParty: amount('third_party'),
  thirdPartyVat: amount('third_party_vat'),
  exportsInside: amount('exports_inside'),
  exportsOutside: amount('exports_outside'),
  exportServices: amount('export_services'),
  freeZone: amount('free_zone'),
  total: amount('total'),

  generationCode: text('generation_code'),
  controlNo: text('control_no'),
  seal: text('seal'),
  generationCodeTo: text('generation_code_to'),
  controlNoTo: text('control_no_to'),
  withholdingNumber: text('withholding_number'),
  withholdingSeries: text('withholding_series'),
  withholdingResolution: text('withholding_resolution'),
  withholdingDate: text('withholding_date'),
  operationType: text('operation_type'),
  costClass: text('cost_class'),
  sector: text('sector'),
  costType: text('cost_type'),
  incomeType: text('income_type'),
  incomeCode: text('income_code'),
  concept: text('concept'),

  sourceModule: text('source_module', { enum: TAX_ENTRY_SOURCES }).notNull(),
  sourceRef: text('source_ref'),
  glEntryId: text('gl_entry_id'),
  status: text('status', { enum: ['activo', 'anulado'] }).notNull(),
  voidKind: text('void_kind', { enum: ['error', 'anulado', 'extraviado'] }),
  voidReason: text('void_reason'),
  voidedBy: text('voided_by'),
  voidedAt: text('voided_at'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [
  index('tax_entries_book_period_idx').on(t.empresaId, t.book, t.period),
  index('tax_entries_number_idx').on(t.empresaId, t.book, t.documentTypeCode, t.number),
  index('tax_entries_party_idx').on(t.empresaId, t.partyId),
  uniqueIndex('tax_entries_source_live_uq').on(t.empresaId, t.sourceModule, t.sourceRef, t.book)
    .where(sql`status = 'activo' and source_ref is not null`),
  uniqueIndex('tax_entries_dte_live_uq').on(t.empresaId, t.book, t.generationCode)
    .where(sql`status = 'activo' and generation_code is not null`),
])

// Income codes of the renta reports (F14, F910) with their usual rate.
export const taxIncomeCodes = sqliteTable('tax_income_codes', {
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  rate: text('rate').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
}, (t) => [primaryKey({ columns: [t.empresaId, t.code] })])

// Every file generated for Hacienda: tells whether the book changed afterwards.
export const taxExportRuns = sqliteTable('tax_export_runs', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  annex: text('annex').notNull(),
  period: text('period').notNull(),
  fileName: text('file_name').notNull(),
  sha256: text('sha256').notNull(),
  rows: integer('rows').notNull(),
  issues: integer('issues').notNull(),
  generatedBy: text('generated_by').notNull(),
  generatedAt: text('generated_at').notNull(),
}, (t) => [index('tax_export_runs_period_idx').on(t.empresaId, t.period)])

export default { taxEntries, taxIncomeCodes, taxExportRuns }
