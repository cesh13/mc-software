import type { PeriodArea, PeriodStateRow, PeriodStatus } from '../periods.js'
import type { SequenceDef, SequenceNumber, SettingValue } from '../settings.js'
import type {
  EntryRef, LedgerEntryLine, LedgerMovementLine, PostEntryRequest, PostPreview, SourceRefKey, VoidResult,
} from '../ledger.js'
import type { Money } from '../money.js'
import type { ApOpenDocument } from '../payables.js'
import type { ItemAccounts, OnHandQuery, StockPostRequest, StockPostResult, StockRef, StockReverseOptions } from '../stock.js'
import type { StoredFile } from '../files.js'
import type { ExportFormat, ReportDoc } from '../report-doc.js'
import type { ServiceContext } from './services.js'

// Contract `periods`, provided by the platform core (contratos.md §2).
// Every method uses ctx.db: pass a context bound to the caller's transaction.
export interface PeriodsService {
  // `periodOrDate`: 'AAAA-MM' or 'AAAA-MM-DD'. No row ⇒ 'open'.
  status(periodOrDate: string, area: PeriodArea): PeriodStatus
  // Throws RuleError 409 'period_closed' if any area is closed or filed.
  assertOpen(periodOrDate: string, areas: PeriodArea[]): void
  close(period: string, area: PeriodArea): PeriodStateRow
  // Requires a reason (REOPEN_REASON_MIN characters). 'filed' cannot be reopened here.
  reopen(period: string, area: PeriodArea, reason: string): PeriodStateRow
  markFiled(period: string, area: PeriodArea, ref: string): PeriodStateRow
  list(area: PeriodArea, year: string): PeriodStateRow[]
}

export type PeriodsFactory = (ctx: ServiceContext) => PeriodsService

// Contract `settings` (contratos.md §8). Keys must be declared by a manifest
// (or the core); values are validated with the declared Zod schema.
export interface SettingsService {
  // Value in force on `at` (AAAA-MM-DD, default today); the declared default when none.
  get<T>(namespace: string, key: string, at?: string): T
  // `validFrom` only for dated settings (required there). Audited.
  set(namespace: string, key: string, value: unknown, validFrom?: string): SettingValue
  history(namespace: string, key: string): SettingValue[]
}

// Contract `sequences` (contratos.md §8). `next` consumes a number inside the
// caller's transaction: if the transaction fails, the number is not used.
export interface SequencesService {
  next(scope: string, key: string): SequenceNumber
  peek(scope: string, key: string): SequenceNumber | null
  define(def: SequenceDef): void
}

// Contract `ledger`, provided by general-ledger (contratos.md §1). The only way a
// module creates, replaces or voids the entry of its document. Bind the service
// to a context on the caller's transaction: the provider never opens its own.
export interface LedgerPosting {
  // Idempotent: the same source+sourceRef with the same content returns the
  // existing entry; different content throws 'already_posted' (use replace).
  post(req: PostEntryRequest): EntryRef
  // Open month, same period and type: lines replaced in place (same id and
  // number). Otherwise the old one is voided and a new one created.
  replace(req: PostEntryRequest): EntryRef
  // Open month: anulada. Closed month: reversal entry dated `date` (open month).
  void(ref: SourceRefKey, opts: { date: string; reason: string }): VoidResult
  find(ref: SourceRefKey): EntryRef | null
  preview(req: PostEntryRequest): PostPreview
  // Read only: debit minus credit of each account, applied entries dated up to
  // `at` (AAAA-MM-DD, inclusive). Accounts without postings come as '0.00'.
  balances(accountIds: string[], at: string): Map<string, Money>
  // Read only: lines of one entry of the empresa, voided ones included.
  lines(entryId: string): LedgerEntryLine[]
  // Read only: the entry itself, whoever made it; null when it is not of the empresa.
  entry(entryId: string): EntryRef | null
  // Read only: lines posted to some accounts between two days (inclusive), in date order.
  movements(accountIds: string[], from: string, to: string): LedgerMovementLine[]
}

// Contract `stock`, provided by inventory (contratos.md §3). The only way another
// module moves stock. Bind it to a context on the caller's transaction: the
// provider never opens its own. It does not post to the ledger: the consumer
// puts the returned costs in its own entry. Pass `can` in the context to allow
// salidas without stock to users with inv.stock.negative.
export interface Stock {
  // Idempotent by source+sourceRef: the same content returns the existing
  // movements; different content throws 'already_posted' (reverse, then post).
  post(req: StockPostRequest): StockPostResult
  // Opposite movements at the same frozen costs, dated `date` (open month).
  reverse(ref: StockRef, opts: StockReverseOptions): StockPostResult
  // The live movements of a document; null when never posted or reversed.
  find(ref: StockRef): StockPostResult | null
  onHand(q: OnHandQuery): string
  averageCost(itemId: string): string
  // Default accounts of some products, for the consumer's entry.
  accountsOf(itemIds: string[]): Map<string, ItemAccounts>
}

// Contract `payables`, provided by accounts-payable (contratos.md §4). Banking pays
// supplier documents through it. Bind it to a context on the caller's transaction.
export type PaymentRequest = {
  bankDocumentId: string
  partyId: string
  date: string
  // How the payment reads in the supplier's statement, e.g. 'CH 000123'.
  reference: string
  applications: { documentId: string; amount: string }[]
}
export interface Payables {
  // Checks supplier, state and balance of each document and records the payment.
  // Returns what to debit, by payable account.
  applyPayment(req: PaymentRequest): { accountId: string; amount: Money }[]
  // Undoes the payment of a bank document. `reversedOn`: null when it never counted
  // (open month), or the day of the reversal. No payment is not an error.
  reversePayment(bankDocumentId: string, reversedOn: string | null): void
  openDocuments(partyId: string): ApOpenDocument[]
  // Current applications of a bank document.
  paymentsOf(bankDocumentId: string): { documentId: string; typeCode: string; number: string; amount: Money }[]
}

// Contract `exports`, provided by the platform core (exportaciones.md §1).
export type ExportedFile = { name: string; mime: string; bytes: Uint8Array }
export interface ExportsService {
  // Never inside a transaction: rendering a PDF is asynchronous.
  render(doc: ReportDoc, format: ExportFormat): Promise<ExportedFile>
}

// Contract `files`, provided by the platform core (exportaciones.md §2). Files
// belong to the empresa of the context and to one record (entity + entityId).
// Content is stored encrypted outside the database; the row goes through ctx.db,
// so a rolled back transaction leaves no visible file.
export interface FilesService {
  save(input: { entity: string; entityId: string; name: string; bytes: Uint8Array }): StoredFile
  list(entity: string, entityId: string): StoredFile[]
  get(id: string): StoredFile | null
  // Verifies the checksum before returning the content.
  read(id: string): { file: StoredFile; bytes: Uint8Array }
  // Hides the file; content is kept.
  void(id: string): void
}
