// Pure VAT arithmetic (modulos-y-orden §2.4): the document that originates the
// tax (sale, purchase) calculates and freezes it with these functions. Browser-safe.
// Rates are percentages as decimal strings ('13', '1').
import { Decimal } from 'decimal.js'
import { ZERO, subMoney, toMoney, type Money } from './money.js'

export type TaxRates = {
  vatRate: string
  withholdingRate: string
  withholdingMinBase: string
  perceptionRate: string
  perceptionMinBase: string
  // Income tax withheld on services without employment and on sujetos excluidos.
  incomeTaxRate: string
  // The empresa itself is classified as "gran contribuyente".
  isLargeTaxpayer: boolean
}

export function percentOf(base: Decimal.Value, rate: Decimal.Value): Money {
  return toMoney(new Decimal(base).times(rate).div(100))
}

// Splits an amount that includes VAT. Rounds once, on the net amount: the
// consumer book applies it to the total of the month (iva64/business-rules §9).
export function splitGross(gross: Decimal.Value, vatRate: Decimal.Value): { net: Money; vat: Money } {
  const net = toMoney(new Decimal(gross).div(new Decimal(vatRate).div(100).plus(1)))
  return { net, vat: subMoney(gross, net) }
}

// `minBase` is inclusive: "igual o superior".
const onMinimum = (base: Decimal.Value, rate: string, minBase: string): Money =>
  new Decimal(base).gt(0) && new Decimal(base).gte(minBase) ? percentOf(base, rate) : ZERO

export type VatBreakdown = { vat: Money; vatWithheld: Money; vatPerceived: Money }

// `goods` false = services: withholding applies to them, perception does not.
type Operation = { taxable: Decimal.Value; otherIsLarge: boolean; goods?: boolean }

// Purchase: a large taxpayer withholds from a supplier that is not one; a large
// supplier collects the perception from an empresa that is not one.
export function purchaseTaxes(op: Operation, r: TaxRates): VatBreakdown {
  return {
    vat: percentOf(op.taxable, r.vatRate),
    vatWithheld: r.isLargeTaxpayer && !op.otherIsLarge ? onMinimum(op.taxable, r.withholdingRate, r.withholdingMinBase) : ZERO,
    vatPerceived: !r.isLargeTaxpayer && op.otherIsLarge && op.goods !== false
      ? onMinimum(op.taxable, r.perceptionRate, r.perceptionMinBase) : ZERO,
  }
}

// Sale with crédito fiscal: the mirror image of the purchase.
export function saleTaxes(op: Operation, r: TaxRates): VatBreakdown {
  return {
    vat: percentOf(op.taxable, r.vatRate),
    vatWithheld: !r.isLargeTaxpayer && op.otherIsLarge ? onMinimum(op.taxable, r.withholdingRate, r.withholdingMinBase) : ZERO,
    vatPerceived: r.isLargeTaxpayer && !op.otherIsLarge && op.goods !== false
      ? onMinimum(op.taxable, r.perceptionRate, r.perceptionMinBase) : ZERO,
  }
}
