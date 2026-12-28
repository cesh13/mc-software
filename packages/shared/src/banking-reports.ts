// Reconciliation and reports of banking (docs/sistema/bancos-cxp.md).
// Browser-safe: only zod, decimal.js and other shared files.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import type { BnkAccountKind, BnkDirection } from './banking.js'
import { isoDate, requiredText, signedAmount, textOrNull } from './fields.js'
import { toMoney, type Money } from './money.js'
import { isPeriod } from './period.js'

// ── Reconciliation ──────────────────────────────────────────────────────

const period = z.string().refine(isPeriod, 'Período inválido (AAAA-MM).')
export const reconciliationQuery = z.object({ accountId: requiredText('la cuenta', 60), period })
export const reconciliationInput = z.object({
  accountId: requiredText('la cuenta', 60), period,
  statementBalance: signedAmount,
  preparedBy: textOrNull(60), reviewedBy: textOrNull(60), approvedBy: textOrNull(60),
  // Every document marked in this month (replaces the previous marks).
  documentIds: z.array(z.string().min(1)).max(5000),
})
export type ReconciliationInput = z.input<typeof reconciliationInput>
export type ReconciliationRow = {
  documentId: string; date: string; typeCode: string; number: string; payeeName: string | null; concept: string
  direction: BnkDirection; amount: Money; marked: boolean
}
export type Reconciliation = {
  accountId: string; period: string; status: 'new' | 'open' | 'closed'
  statementBalance: Money; preparedBy: string | null; reviewedBy: string | null; approvedBy: string | null
  bookBalance: Money
  // Not yet seen by the bank, of `rows` that are not marked.
  outstandingIn: Money; outstandingOut: Money
  // book − (statement + outstandingIn − outstandingOut); zero when it reconciles.
  difference: Money
  closedAt: string | null
  rows: ReconciliationRow[]
}
export function reconcileTotals(bookBalance: Money, statementBalance: Money, rows: Pick<ReconciliationRow, 'direction' | 'amount' | 'marked'>[]) {
  let inn = new Decimal(0)
  let out = new Decimal(0)
  for (const r of rows) {
    if (r.marked) continue
    if (r.direction === 'in') inn = inn.plus(r.amount)
    else out = out.plus(r.amount)
  }
  return {
    outstandingIn: toMoney(inn), outstandingOut: toMoney(out),
    difference: toMoney(new Decimal(bookBalance).minus(new Decimal(statementBalance).plus(inn).minus(out))),
  }
}

// ── Reports ─────────────────────────────────────────────────────────────

export const bankAtQuery = z.object({ at: isoDate })
export const bankBookQuery = z.object({ accountId: requiredText('la cuenta', 60), from: isoDate, to: isoDate })
export const bankRangeQuery = z.object({ from: isoDate, to: isoDate, accountId: z.string().optional() })

export type BankBalanceRow = {
  accountId: string; number: string; name: string; bankName: string; kind: BnkAccountKind
  balance: Money
  // Balance of its ledger account and the part the documents do not explain.
  glAccountCode: string; ledgerBalance: Money; difference: Money
  // More than one bank account posts to the same ledger account: the comparison adds them up.
  sharedLedgerAccount: boolean
}
export type BankBookRow = {
  documentId: string; date: string; typeCode: string; number: string; payeeName: string | null; concept: string
  in: Money; out: Money; balance: Money; reversal: boolean
}
export type BankBook = { opening: Money; rows: BankBookRow[]; totalIn: Money; totalOut: Money; closing: Money }
export type AvailabilityRow = {
  accountId: string; number: string; name: string; bankName: string
  previous: Money; in: Money; out: Money; balance: Money
  // Checks already in the books that the bank cannot pay until a later date.
  postDated: Money; available: Money
}
export type UnlinkedLine = {
  lineId: string; entryId: string; date: string; period: string; entryTypeCode: string; number: string
  concept: string; detail: string; source: string; in: Money; out: Money
}
export type CashFlowRow = { accountId: string; accountCode: string; accountName: string; in: Money; out: Money; net: Money }
