import { Decimal } from 'decimal.js'
import {
  addMoney, subMoney, toMoney, type AvailabilityRow, type BankBalanceRow, type BankBook, type CashFlowRow, type Money,
} from '@accounting/shared'
import type { Ctx } from '@accounting/shared/server'
import { bankAccounts } from './catalogs.js'
import { ledgerOf } from './common.js'
import { balanceOf, legsUntil, sumLegs } from './legs.js'

const dayBefore = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

// Balance of every account next to its ledger account (legacy "Saldos en bancos").
export function balancesReport(ctx: Ctx, at: string): BankBalanceRow[] {
  const accounts = bankAccounts.list(ctx, true)
  const legs = legsUntil(ctx, at)
  const balance = new Map(accounts.map((a) => [a.id, balanceOf(bankAccounts.row(ctx, a.id), legs.filter((l) => l.accountId === a.id), at)]))
  const byLedger = new Map<string, Money>()
  for (const a of accounts) byLedger.set(a.glAccountId, addMoney(byLedger.get(a.glAccountId) ?? 0, balance.get(a.id)!))
  const ledger = ledgerOf(ctx).balances([...byLedger.keys()], at)
  return accounts.map((a) => ({
    accountId: a.id, number: a.number, name: a.name, bankName: a.bankName, kind: a.kind, balance: balance.get(a.id)!,
    glAccountCode: a.glAccountCode, ledgerBalance: ledger.get(a.glAccountId)!,
    difference: subMoney(ledger.get(a.glAccountId)!, byLedger.get(a.glAccountId)!),
    sharedLedgerAccount: accounts.filter((x) => x.glAccountId === a.glAccountId).length > 1,
  }))
}

// Movements of one account with running balance (legacy "Libro auxiliar de bancos").
export function bankBook(ctx: Ctx, accountId: string, from: string, to: string): BankBook {
  const account = bankAccounts.row(ctx, accountId)
  const legs = legsUntil(ctx, to, accountId)
  const inRange = legs.filter((l) => l.date >= from)
  // An opening balance dated inside the range still opens the book.
  const base = account.openingDate >= from && account.openingDate <= to ? account.openingBalance : balanceOf(account, legs, dayBefore(from))
  let balance = new Decimal(base)
  const rows = inRange.map((l) => {
    balance = l.direction === 'in' ? balance.plus(l.amount) : balance.minus(l.amount)
    return {
      documentId: l.documentId, date: l.date, typeCode: l.typeCode, number: l.number, payeeName: l.payeeName, concept: l.concept,
      in: l.direction === 'in' ? l.amount : '0.00', out: l.direction === 'out' ? l.amount : '0.00',
      balance: toMoney(balance), reversal: l.reversal,
    }
  })
  const t = sumLegs(inRange)
  return { opening: base, rows, totalIn: t.in, totalOut: t.out, closing: toMoney(balance) }
}

// Money on hand by account (legacy "Disponibilidad bancaria").
export function availabilityReport(ctx: Ctx, from: string, to: string): AvailabilityRow[] {
  const legs = legsUntil(ctx, to)
  return bankAccounts.list(ctx).filter((a) => a.affectsAvailability).map((a) => {
    const own = legs.filter((l) => l.accountId === a.id)
    const book = bankBook(ctx, a.id, from, to)
    const postDated = sumLegs(own.filter((l) => l.postDatedFor && l.postDatedFor > to && !(l.reversedOn && l.reversedOn <= to))).out
    return {
      accountId: a.id, number: a.number, name: a.name, bankName: a.bankName, previous: book.opening, in: book.totalIn,
      out: book.totalOut, balance: book.closing, postDated, available: addMoney(book.closing, postDated),
    }
  })
}

// Where the money came from and went to, by counterpart account (legacy "Flujo de efectivo").
export function cashFlowReport(ctx: Ctx, from: string, to: string, accountId?: string): CashFlowRow[] {
  const ledger = ledgerOf(ctx)
  const bankLedger = new Set(bankAccounts.rows(ctx).map((a) => a.glAccountId))
  const totals = new Map<string, { code: string; name: string; in: Decimal; out: Decimal }>()
  const seen = new Set<string>()
  for (const leg of legsUntil(ctx, to, accountId)) {
    // An entry shared by several movements counts once.
    const key = `${leg.glEntryId}|${leg.reversal}`
    if (leg.date < from || !leg.glEntryId || seen.has(key)) continue
    seen.add(key)
    for (const l of ledger.lines(leg.glEntryId)) {
      if (bankLedger.has(l.accountId)) continue
      const t = totals.get(l.accountId) ?? { code: l.accountCode, name: l.accountName, in: new Decimal(0), out: new Decimal(0) }
      t.in = t.in.plus(leg.reversal ? l.debit : l.credit)
      t.out = t.out.plus(leg.reversal ? l.credit : l.debit)
      totals.set(l.accountId, t)
    }
  }
  return [...totals].map(([id, t]) => ({
    accountId: id, accountCode: t.code, accountName: t.name, in: toMoney(t.in), out: toMoney(t.out), net: toMoney(t.in.minus(t.out)),
  })).sort((p, q) => p.accountCode.localeCompare(q.accountCode))
}
