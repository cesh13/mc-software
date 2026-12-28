import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { BNK_ACCOUNT_KINDS, BNK_DIRECTIONS, BNK_TYPE_KINDS } from '@accounting/shared'
import { coaAccountsRef, coreEmpresasRef, glEntryTypesRef } from '../refs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const stamps = () => ({ createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull() })

// Legacy TBANCO.
export const bnkBanks = sqliteTable('bnk_banks', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  ...stamps(),
}, (t) => [uniqueIndex('bnk_banks_empresa_code_uq').on(t.empresaId, t.code)])

// Legacy CTABANCO. No stored balance: it is always calculated from the documents.
export const bnkAccounts = sqliteTable('bnk_accounts', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('number').notNull(),
  name: text('name').notNull(),
  bankId: text('bank_id').notNull().references(() => bnkBanks.id),
  kind: text('kind', { enum: BNK_ACCOUNT_KINDS }).notNull(),
  glAccountId: text('gl_account_id').notNull().references(() => coaAccountsRef.id),
  openingBalance: text('opening_balance').notNull(),
  openingDate: text('opening_date').notNull(),
  openedOn: text('opened_on'),
  maturityDate: text('maturity_date'),
  interestRate: text('interest_rate'),
  nextCheckNumber: text('next_check_number'),
  liofExempt: integer('liof_exempt', { mode: 'boolean' }).notNull().default(false),
  affectsAvailability: integer('affects_availability', { mode: 'boolean' }).notNull().default(true),
  notes: text('notes'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  legacyKey: text('legacy_key'),
  ...stamps(),
}, (t) => [
  uniqueIndex('bnk_accounts_empresa_number_uq').on(t.empresaId, t.code),
  index('bnk_accounts_gl_idx').on(t.empresaId, t.glAccountId),
])

// Legacy TMOV: what the operation is, which way the money goes and its entry type.
export const bnkTransactionTypes = sqliteTable('bnk_transaction_types', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  kind: text('kind', { enum: BNK_TYPE_KINDS }).notNull(),
  direction: text('direction', { enum: BNK_DIRECTIONS }).notNull(),
  entryTypeId: text('entry_type_id').notNull().references(() => glEntryTypesRef.id),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  ...stamps(),
}, (t) => [uniqueIndex('bnk_transaction_types_empresa_code_uq').on(t.empresaId, t.code)])
