import { Decimal } from 'decimal.js'
import { toMoney } from '@accounting/shared'
import type { BankAccountInfo } from './catalogs.js'
import type { BankCtx } from './context.js'
import type { ApDocument } from './payables-documents.js'

type Amount = { n: string }
const sum = (rows: Amount[]) => rows.reduce((a, r) => a.plus(r.n), new Decimal(0))

// Debit less credit of a ledger account, over every live entry.
const ledgerBalance = (ctx: BankCtx, accountId: string, until = '9999-12-31'): Decimal => sum((ctx.db.prepare(
  `SELECT l.debit, l.credit FROM gl_journal_lines l JOIN gl_journal_entries e ON e.id = l.entry_id
   WHERE e.empresa_id = ? AND e.is_active = 1 AND l.account_id = ? AND e.date <= ?`,
).all(ctx.empresaId, accountId, until) as { debit: string; credit: string }[]).map((r) => ({ n: new Decimal(r.debit).minus(r.credit).toFixed() })))

// Opening balance + movements of each bank account against its ledger account, with
// what explains the difference. CTABANCO.SALDOACT is wrong in the legacy and is not used.
export function checkBankParity(ctx: BankCtx, accounts: Iterable<BankAccountInfo>): void {
  const list = [...accounts]
  for (const a of list) {
    const docs = ctx.db.prepare(
      `SELECT d.direction, d.amount, d.gl_line_id, d.gl_entry_id FROM bnk_documents d
       WHERE d.account_id = ? AND d.status = 'issued' AND d.date > ?`,
    ).all(a.id, a.openingDate) as { direction: string; amount: string; gl_line_id: string | null; gl_entry_id: string | null }[]
    const signed = (rows: typeof docs) => sum(rows.map((r) => ({ n: r.direction === 'in' ? r.amount : `-${r.amount}` })))
    const documents = signed(docs).plus(a.openingBalance)
    const ledger = ledgerBalance(ctx, a.glAccountId)
    // Lines no movement describes (as in "Movimientos sin documento"); and movements with another amount than their entry.
    const unlinked = ctx.db.prepare(
      `SELECT l.debit, l.credit FROM gl_journal_lines l JOIN gl_journal_entries e ON e.id = l.entry_id
       WHERE e.empresa_id = ? AND e.is_active = 1 AND l.account_id = ? AND e.date > ?
         AND NOT EXISTS (SELECT 1 FROM bnk_documents d WHERE d.gl_line_id = l.id AND d.status = 'issued')
         AND NOT EXISTS (SELECT 1 FROM bnk_documents d JOIN bnk_accounts b ON b.id = d.account_id
                         WHERE d.gl_entry_id = e.id AND d.gl_line_id IS NULL AND d.status = 'issued' AND b.gl_account_id = l.account_id)`,
    ).all(ctx.empresaId, a.glAccountId, a.openingDate) as { debit: string; credit: string }[]
    const unlinkedNet = sum(unlinked.map((r) => ({ n: new Decimal(r.debit).minus(r.credit).toFixed() })))
    const mismatched = docs.filter((d) => !d.gl_line_id)
    const entries = [...new Set(mismatched.map((d) => d.gl_entry_id).filter((x): x is string => !!x))]
    const bankLines = ctx.db.prepare(
      `SELECT l.debit, l.credit FROM gl_journal_lines l WHERE l.entry_id = ? AND l.account_id = ?
       AND NOT EXISTS (SELECT 1 FROM bnk_documents d WHERE d.gl_line_id = l.id AND d.status = 'issued')`,
    )
    const booked = sum(entries.flatMap((id) => bankLines.all(id, a.glAccountId) as { debit: string; credit: string }[])
      .map((r) => ({ n: new Decimal(r.debit).minus(r.credit).toFixed() })))
    ctx.report.parity.accounts.push({
      account: a.number, glAccount: codeOf(ctx, a.glAccountId), documents: toMoney(documents), ledger: toMoney(ledger),
      difference: toMoney(ledger.minus(documents)),
      openingDifference: toMoney(ledgerBalance(ctx, a.glAccountId, a.openingDate).minus(a.openingBalance)), unlinkedLines: unlinked.length, unlinkedNet: toMoney(unlinkedNet),
      amountDifferences: toMoney(booked.minus(signed(mismatched))), shared: list.some((x) => x !== a && x.glAccountId === a.glAccountId),
    })
  }
}

const codeOf = (ctx: BankCtx, accountId: string): string =>
  (ctx.db.prepare('SELECT code FROM coa_accounts WHERE id = ?').get(accountId) as { code: string }).code

// Calculated balance of each document against QUEDAN.SALDO, and of each supplier
// against its ledger account when no other supplier uses it.
export function checkPayablesParity(ctx: BankCtx, docs: Iterable<ApDocument>, payableOf: Map<string, string>): void {
  const { parity } = ctx.report
  const paid = ctx.db.prepare("SELECT a.amount AS n FROM ap_payment_applications a JOIN ap_payments p ON p.id = a.payment_id WHERE a.document_id = ? AND p.status = 'open'")
  const notes = ctx.db.prepare("SELECT CASE effect WHEN 'increase' THEN total ELSE '-' || total END AS n FROM ap_documents WHERE applies_to_id = ? AND status = 'open'")
  const total = ctx.db.prepare('SELECT total AS n FROM ap_documents WHERE id = ?')
  const bySupplier = new Map<string, Decimal>()
  for (const d of docs) {
    if (d.isNote || d.voided) continue
    const computed = sum([total.get(d.id) as Amount, ...(notes.all(d.id) as Amount[])]).minus(sum(paid.all(d.id) as Amount[]))
    parity.documentsCompared++
    if (toMoney(computed) !== d.balance) parity.documents.push({ document: d.label, legacy: d.balance!, computed: toMoney(computed) })
    bySupplier.set(d.supplier, (bySupplier.get(d.supplier) ?? new Decimal(0)).plus(computed))
  }
  const users = new Map<string, number>()
  for (const id of payableOf.values()) users.set(id, (users.get(id) ?? 0) + 1)
  for (const [supplier, balance] of bySupplier) {
    const accountId = payableOf.get(supplier)
    if (!accountId || users.get(accountId) !== 1) continue
    const ledger = ledgerBalance(ctx, accountId).negated()
    if (!ledger.equals(balance)) parity.suppliers.push({ supplier, glAccount: codeOf(ctx, accountId), documents: toMoney(balance), ledger: toMoney(ledger) })
  }
}
