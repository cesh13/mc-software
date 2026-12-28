// Types and arithmetic of a sale (docs/sistema/modulos-y-orden.md §3.1). Browser-safe.
import { Decimal } from 'decimal.js'
import { addMoney, subMoney, toMoney, type Money } from './money.js'
import { percentOf, saleTaxes, splitGross, type TaxRates } from './tax-calc.js'

export const SALE_TYPES = ['C', 'F', 'E', 'NC', 'ND'] as const
export type SaleType = (typeof SALE_TYPES)[number]
export const SALE_TYPE_LABELS: Record<SaleType, string> = {
  C: 'Crédito fiscal', F: 'Factura', E: 'Factura de exportación', NC: 'Nota de crédito', ND: 'Nota de débito',
}
// Hacienda's document code (CAT-002).
export const SALE_MH_CODES: Record<SaleType, '01' | '03' | '05' | '06' | '11'> = { C: '03', F: '01', E: '11', NC: '05', ND: '06' }

export const SALE_CONDITIONS = ['contado', 'credito'] as const
export type SaleCondition = (typeof SALE_CONDITIONS)[number]
export const LINE_TAXES = ['gravado', 'exento', 'no_sujeto'] as const
export type LineTax = (typeof LINE_TAXES)[number]
export const LINE_TAX_LABELS: Record<LineTax, string> = { gravado: 'Gravado', exento: 'Exento', no_sujeto: 'No sujeto' }
export const CREDIT_REASONS = ['devolucion', 'vencimiento', 'averia', 'rebaja'] as const
export type CreditReason = (typeof CREDIT_REASONS)[number]
export const CREDIT_REASON_LABELS: Record<CreditReason, string> = {
  devolucion: 'Devolución', vencimiento: 'Producto vencido', averia: 'Avería', rebaja: 'Rebaja de precio (sin devolver producto)',
}

// ── Arithmetic ──────────────────────────────────────────────────────────
export type VatRounding = 'total' | 'linea'
export type SaleCalcLine = { quantity: string; unitPrice: string; discountPct?: string | null; tax: LineTax }
export type SaleLineAmounts = { gross: Money; discount: Money; amount: Money; vat: Money }
export type SaleTotals = {
  discount: Money
  // Without VAT, whatever the document type.
  taxable: Money
  exempt: Money
  nonSubject: Money
  vat: Money
  vatWithheld: Money
  vatPerceived: Money
  freight: Money
  insurance: Money
  total: Money
}

// Prices of a factura (F) include VAT; those of a crédito fiscal and its notes do not.
export const priceIncludesVat = (type: SaleType) => type === 'F'

export function saleLineAmounts(type: SaleType, l: SaleCalcLine, vatRate: string): SaleLineAmounts {
  const gross = toMoney(new Decimal(l.quantity).times(l.unitPrice))
  const discount = percentOf(gross, l.discountPct || '0')
  const amount = subMoney(gross, discount)
  const vat = l.tax !== 'gravado' || type === 'E' ? '0.00' : priceIncludesVat(type) ? splitGross(amount, vatRate).vat : percentOf(amount, vatRate)
  return { gross, discount, amount, vat }
}

export type SaleCalcOptions = {
  type: SaleType
  rates: TaxRates
  customerIsLarge?: boolean
  // Goods and services mixed: perception applies to goods only.
  goodsTaxable?: Money
  rounding?: VatRounding
  freight?: string
  insurance?: string
}

export function saleTotals(lines: readonly SaleCalcLine[], o: SaleCalcOptions): SaleTotals {
  const rows = lines.map((l) => ({ tax: l.tax, ...saleLineAmounts(o.type, l, o.rates.vatRate) }))
  const sum = (tax: LineTax) => addMoney(...rows.filter((r) => r.tax === tax).map((r) => r.amount))
  const priced = sum('gravado')
  const exempt = sum('exento')
  const nonSubject = sum('no_sujeto')
  const freight = toMoney(o.freight || '0')
  const insurance = toMoney(o.insurance || '0')
  const byLine = addMoney(...rows.map((r) => r.vat))
  let taxable = priced
  let vat: Money = '0.00'
  let vatWithheld: Money = '0.00'
  let vatPerceived: Money = '0.00'
  if (priceIncludesVat(o.type)) {
    vat = o.rounding === 'linea' ? byLine : splitGross(priced, o.rates.vatRate).vat
    taxable = subMoney(priced, vat)
    // A large taxpayer withholds on facturas too, on the amount without VAT (INV64 §3.6).
    vatWithheld = saleTaxes({ taxable, otherIsLarge: !!o.customerIsLarge }, o.rates).vatWithheld
  } else if (o.type !== 'E') {
    const t = saleTaxes({ taxable: priced, otherIsLarge: !!o.customerIsLarge }, o.rates)
    const goods = o.goodsTaxable === undefined ? t : saleTaxes({ taxable: o.goodsTaxable, otherIsLarge: !!o.customerIsLarge }, o.rates)
    vat = o.rounding === 'linea' ? byLine : t.vat
    vatWithheld = t.vatWithheld
    vatPerceived = goods.vatPerceived
  }
  return {
    discount: addMoney(...rows.map((r) => r.discount)), taxable, exempt, nonSubject, vat, vatWithheld, vatPerceived, freight, insurance,
    total: subMoney(addMoney(taxable, exempt, nonSubject, vat, vatPerceived, freight, insurance), vatWithheld),
  }
}
