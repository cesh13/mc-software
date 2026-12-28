import { Decimal } from 'decimal.js'
import { purchaseCost, toMoney } from '@accounting/shared'
import { str } from '../contac/source.js'
import { dec } from '../inventory/source.js'
import { note } from '../inventory/types.js'
import { insert, upper, type BankCtx } from './context.js'

// One PROVISIO line. `amount` is positive on the side a purchase debits.
export type ProvisionLine = { accountId: string | undefined; code: string; center: string; detail: string; amount: Decimal }
export type Amounts = {
  taxable: string; exempt: string; vat: string; vatWithheld: string; vatPerceived: string; incomeTax: string; otherCharge: string; total: string
}
export type TaxKey = 'payableAccountId' | 'vatAccountId' | 'vatPerceivedAccountId' | 'vatWithheldAccountId' | 'incomeTaxAccountId'

// How often each account was used for each purpose, to propose the settings.
export type Votes = Map<string, Map<string, number>>
export function vote(votes: Votes, key: string, value: string): void {
  const own = votes.get(key) ?? new Map<string, number>()
  own.set(value, (own.get(value) ?? 0) + 1)
  votes.set(key, own)
}

export const provisionKey = (supplier: unknown, type: unknown, number: unknown, isNote: boolean): string =>
  `${isNote ? 'N|' : ''}${[supplier, type, number].map(upper).join('|')}`

// PROVISIO lines by document. ORIGEN does not tell notes from purchases (newer versions
// of the program write 0 in both), so a line is a note's only if NCREDEB has it and QUEDAN does not.
export function readProvisionLines(ctx: BankCtx): Map<string, ProvisionLine[]> {
  const out = new Map<string, ProvisionLine[]>()
  const keys = (table: string) => new Set([...ctx.src.rows(table)].map((r) => provisionKey(r['provedor'], r['tipcomp'], r['comprob'], false)))
  const purchases = keys('QUEDAN')
  const notes = keys('NCREDEB')
  for (const r of ctx.src.rows('PROVISIO')) {
    const amount = dec(r['cargo']).minus(dec(r['abono']))
    if (amount.isZero()) continue
    const plain = provisionKey(r['provedor'], r['doc'], r['numero'], false)
    const key = provisionKey(r['provedor'], r['doc'], r['numero'], notes.has(plain) && !purchases.has(plain))
    const code = upper(r['cta'])
    out.set(key, [...(out.get(key) ?? []), { accountId: ctx.accounts.get(code), code, center: upper(r['ccosto']), detail: str(r['concepto']), amount }])
  }
  return out
}

// Takes out of the provision what the program calculates (supplier and taxes) and
// keeps the rest as the cost. Returns the account of the debt, when it is there.
export function importCostLines(
  ctx: BankCtx, doc: { id: string; label: string; increase: boolean; amounts: Amounts }, lines: ProvisionLine[], votes: Votes,
): string | null {
  const side = doc.increase ? 1 : -1
  let rest = lines.map((l) => ({ ...l, amount: l.amount.mul(side) }))
  const take = (key: TaxKey, amount: string, debit: boolean): string | null => {
    const wanted = new Decimal(amount).mul(debit ? 1 : -1)
    if (wanted.isZero()) return null
    const hit = rest.find((l) => l.amount.equals(wanted))
    if (!hit) return null
    rest = rest.filter((l) => l !== hit)
    if (hit.accountId) vote(votes, key, hit.accountId)
    return hit.accountId ?? null
  }
  const a = doc.amounts
  const payable = take('payableAccountId', a.total, false)
  take('vatAccountId', a.vat, true)
  take('vatPerceivedAccountId', a.vatPerceived, true)
  take('vatWithheldAccountId', a.vatWithheld, false)
  take('incomeTaxAccountId', a.incomeTax, false)
  const sum = rest.reduce((n, l) => n.plus(l.amount), new Decimal(0))
  const usable = rest.every((l) => l.accountId && l.amount.isPos()) && sum.equals(purchaseCost(a))
  if (!usable) {
    note(ctx.report, 'costo_sin_detalle', doc.label)
    return payable
  }
  rest.forEach((l, i) => insert(ctx, 'ap_cost_lines', {
    document_id: doc.id, line_no: i + 1, account_id: l.accountId, cost_center_id: ctx.costCenters.get(l.center) ?? null,
    detail: l.detail.slice(0, 200), amount: toMoney(l.amount),
  }))
  return payable
}
