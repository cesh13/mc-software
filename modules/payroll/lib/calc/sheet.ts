import { Decimal } from 'decimal.js'
import { toMoney, type TaxBracket } from '@accounting/shared'
import type { CalcInput, CalcItem, CalcLine, Concept, SystemKey } from './types.js'

const D = (v: Decimal.Value) => new Decimal(v)
export const pctOf = (base: Decimal.Value, rate: string): Decimal => D(base).mul(rate).div(100)

// Withholding of a bracket table on a base already rounded to cents.
export function bracketTax(table: TaxBracket[], base: Decimal.Value): string {
  const b = D(toMoney(base))
  if (b.lte(0)) return '0.00'
  const row = table.find((t) => b.gte(t.from) && (t.to === null || b.lte(t.to)))
  if (!row || D(row.rate).isZero()) return row ? toMoney(row.fixed) : '0.00'
  // "Sobre el exceso de" the previous limit, one cent below where the bracket starts.
  return toMoney(pctOf(b.minus(D(row.from).minus('0.01')), row.rate).plus(row.fixed))
}

type AddOptions = { quantity?: string | null; note?: string | null; recurringId?: string | null }

// The concepts of one employee while the calculation adds them.
export class Sheet {
  readonly items: CalcItem[] = []
  readonly warnings: string[] = []
  private readonly bases = { isss: D(0), pension: D(0), tax: D(0) }

  constructor(private readonly input: CalcInput) {}

  // Rounds to cents once, here. Zero amounts leave no item.
  add(concept: Concept, amount: Decimal.Value, o: AddOptions = {}): string {
    const value = toMoney(amount)
    if (D(value).isZero()) return value
    this.items.push({
      conceptId: concept.id, kind: concept.kind, quantity: o.quantity ?? null, amount: value,
      recurringId: o.recurringId ?? null, note: o.note ?? null, sort: concept.sort,
    })
    const sign = concept.kind === 'ingreso' ? 1 : concept.kind === 'descuento' ? -1 : 0
    if (concept.affectsIsss) this.bases.isss = this.bases.isss.plus(D(value).mul(sign))
    if (concept.affectsPension) this.bases.pension = this.bases.pension.plus(D(value).mul(sign))
    if (concept.affectsTax) this.bases.tax = this.bases.tax.plus(D(value).mul(sign))
    return value
  }

  addKey(key: SystemKey, amount: Decimal.Value, o: AddOptions = {}): string {
    return this.add(this.input.concepts.byKey(key), amount, o)
  }

  base(which: 'isss' | 'pension' | 'tax'): string {
    return toMoney(Decimal.max(0, this.bases[which]))
  }

  // A part of an income already added that pays no income tax (exempt aguinaldo).
  exemptTax(amount: Decimal.Value): void {
    this.bases.tax = this.bases.tax.minus(amount)
  }

  // Novelties that name a concept, and the discounts and incomes that repeat.
  addTyped(): void {
    for (const n of this.input.novelties) {
      if (n.kind === 'concepto' && n.conceptId && n.amount) {
        this.add(this.input.concepts.byId(n.conceptId), n.amount, { quantity: n.quantity, note: n.note })
      }
    }
    for (const r of this.input.recurring) {
      this.add(this.input.concepts.byId(r.conceptId), r.amount, { recurringId: r.id, note: r.reference })
    }
  }

  total(kind: CalcItem['kind']): string {
    return toMoney(this.items.filter((i) => i.kind === kind).reduce((a, i) => a.plus(i.amount), D(0)))
  }

  finish(extra: Pick<CalcLine, 'daysWorked' | 'salary' | 'exemptAguinaldo' | 'taxBase'>): CalcLine {
    const gross = this.total('ingreso')
    const deductions = this.total('descuento')
    const net = toMoney(D(gross).minus(deductions))
    if (D(net).lt(0)) this.warnings.push('Los descuentos superan los ingresos: el líquido queda negativo.')
    return {
      ...extra, isssBase: this.base('isss'), pensionBase: this.base('pension'), gross, deductions, net,
      employerCost: this.total('patronal'), warnings: this.warnings,
      items: [...this.items].sort((a, b) => a.sort - b.sort),
    }
  }
}
