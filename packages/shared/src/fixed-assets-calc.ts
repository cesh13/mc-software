// Straight-line depreciation (docs/legacy/afijo64/business-rules.md §4). Browser-safe:
// the asset form shows the same monthly amount the run will post.
import { Decimal } from 'decimal.js'
import { toMoney, type Money } from './money.js'
import { lastDayOfPeriod, type Period } from './period.js'

// Money values are exact strings; `anchor*` is the point the current monthly amount
// was computed from: zero, the opening balance, or the last change of cost, residual or life.
export type DepreciationBasis = {
  cost: Money
  salvage: Money
  lifeMonths: number
  anchorAccumulated: Money
  anchorInstallments: number
}
export type DepreciationProgress = { accumulated: Money; installments: number }

const spread = (amount: Decimal, installments: number): Decimal =>
  installments <= 1 ? amount : new Decimal(toMoney(amount.div(installments)))

export function depreciableAmount(b: Pick<DepreciationBasis, 'cost' | 'salvage'>): Money {
  return toMoney(new Decimal(b.cost).minus(b.salvage))
}

// Regular monthly amount: what is left at the anchor over the installments left there.
export function monthlyDepreciation(b: DepreciationBasis): Money {
  if (b.lifeMonths <= 0) return '0.00'
  const left = new Decimal(depreciableAmount(b)).minus(b.anchorAccumulated)
  if (left.lte(0)) return '0.00'
  return toMoney(Decimal.max(spread(left, b.lifeMonths - b.anchorInstallments), '0.01'))
}

// Amount of the next installment. It ends by balance, never above what is left;
// the last one takes the whole remainder, rounding cents included.
export function nextInstallment(b: DepreciationBasis, p: DepreciationProgress): Money {
  if (b.lifeMonths <= 0) return '0.00'
  const left = new Decimal(depreciableAmount(b)).minus(p.accumulated)
  if (left.lte(0)) return '0.00'
  if (p.installments + 1 >= b.lifeMonths) return toMoney(left)
  // Runs before the anchor were voided: spread again from where the asset is now.
  const regular = p.installments < b.anchorInstallments
    ? Decimal.max(spread(left, b.lifeMonths - p.installments), '0.01')
    : new Decimal(monthlyDepreciation(b))
  return toMoney(Decimal.min(regular, left))
}

// The next `count` installments (fewer if the asset finishes first).
export function nextInstallments(b: DepreciationBasis, p: DepreciationProgress, count: number): Money[] {
  const out: Money[] = []
  let cur = p
  while (out.length < count) {
    const amount = nextInstallment(b, cur)
    if (new Decimal(amount).lte(0)) break
    out.push(amount)
    cur = { accumulated: toMoney(new Decimal(cur.accumulated).plus(amount)), installments: cur.installments + 1 }
  }
  return out
}

// Whole months from `a` to `b` ('AAAA-MM'); negative when b is earlier.
export function monthsBetween(a: Period, b: Period): number {
  const n = (p: Period) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7))
  return n(b) - n(a)
}

// Legacy rule: bought any day of the month ⇒ the whole month depreciates.
export function startsBy(serviceDate: string, period: Period): boolean {
  return serviceDate <= lastDayOfPeriod(period)
}
