import type { ChargeRequest, CreditCheck, CustomerTerms, ReceivableRef } from '../receivables.js'
import type { DteInvalidationRequest, DteIssued, DteIssueRequest, DteRef, DteStatus } from '../dte.js'
import type { EmpresaProfile } from '../empresa-profile.js'
import type { Money } from '../money.js'

// Contract `receivables`, provided by accounts-receivable (contratos.md §4). Bind it
// to a context on the caller's transaction. Charges do not post: the entry of the
// sale already did. The receipt of a cash sale does post (source 'cxc').
export interface Receivables {
  // Idempotent by source+sourceRef.
  createCharge(req: ChargeRequest): { arDocumentId: string; receiptId: string | null }
  // Fails with 'has_applications' when it was collected; the automatic receipt of a
  // cash sale and the application of a credit note are undone with it.
  voidCharge(ref: ReceivableRef, opts: { date: string; reason: string }): void
  // Balance of one sale, or of a customer (what they owe minus their credits).
  balance(q: { sourceRef?: string; partyId?: string; at?: string }): Money
  terms(partyId: string): CustomerTerms
  // Control account of the customer: their own or the default one.
  accountFor(partyId: string): string
  creditCheck(q: { partyId: string; amount: Money; date: string }): CreditCheck
}

// Contract `dte`, provided by dte (contratos.md §6). `issue`, `discard` and
// `requestInvalidation` run inside the issuer's transaction and never touch the
// network; `transmit` and `reconcile` must be called outside any transaction.
export interface Dte {
  // Builds and validates the document and assigns its control number and
  // generation code once. Idempotent by source+sourceRef.
  issue(req: DteIssueRequest): DteIssued
  // Corrects a rejected document (customer or company data) and queues it again with
  // the same control number and generation code (Normativa 2.0 §10). Same amounts.
  replace(req: DteIssueRequest): DteIssued
  // A document Hacienda never accepted. Its number stays used.
  discard(ref: DteRef, reason: string): void
  // Throws 'invalidation_deadline' when the term has passed.
  requestInvalidation(ref: DteRef, req: DteInvalidationRequest): void
  status(ref: DteRef): DteStatus | null
  transmit(ref: DteRef, opts?: { waitMs?: number }): Promise<DteStatus>
  reconcile(ref: DteRef): Promise<DteStatus>
}

// Contract `empresaProfile`, provided by the platform core: the fiscal card.
export interface EmpresaProfileReader {
  get(): EmpresaProfile
}

// Contract `secrets`, provided by the platform core (contratos.md §6.9). Values are
// encrypted with a key kept in the operating system's credential store. Reading is
// for modules only: no route returns a value.
export interface SecretsService {
  set(name: string, value: string): void
  get(name: string): string | null
  has(name: string): boolean
}
