import { Decimal } from 'decimal.js'
import {
  addMoney, saleLineAmounts, saleTotals, subMoney, toMoney, type LineTax, type Money, type SaleTotals, type SaleType, type SaleValues,
  type TaxRates, type VatRounding,
} from '@accounting/shared'
import { fail, setting, type Ctx } from '../lib/context.js'
import type { ItemRow } from './items.js'

export type CalcLine = {
  item: ItemRow | null
  code: string | null
  description: string
  unitCode: string
  isService: boolean
  quantity: string
  unitPrice: string
  discountPct: string
  discount: Money
  amount: Money
  vat: Money
  // What the line sold without VAT; the lines add up to the document exactly.
  net: Money
  tax: LineTax
  lotNo: string | null
  originalLineId: string | null
}
type Draft = Omit<CalcLine, 'discount' | 'amount' | 'vat' | 'net'>

export type CalcOptions = { type: SaleType; rates: TaxRates; customerIsLarge: boolean; freight?: string; insurance?: string }

export function calculate(ctx: Ctx, drafts: Draft[], o: CalcOptions): { lines: CalcLine[]; totals: SaleTotals } {
  const rounding = setting<VatRounding>(ctx, 'vatRounding')
  const priced = drafts.map((d) => ({ ...d, ...saleLineAmounts(o.type, d, o.rates.vatRate) }))
  const goodsTaxable = addMoney(...priced.filter((l) => l.tax === 'gravado' && !l.isService).map((l) => l.amount))
  const totals = saleTotals(drafts, { ...o, goodsTaxable, rounding })
  return { totals, lines: withNet(priced, o.type, totals) }
}

// A factura carries VAT inside the price: the cent left by rounding each line goes to the largest.
export function withNet<L extends { amount: Money; vat: Money; tax: LineTax }>(lines: L[], type: SaleType, totals: SaleTotals) {
  const rows = lines.map((l) => ({ ...l, net: type === 'F' && l.tax === 'gravado' ? subMoney(l.amount, l.vat) : l.amount }))
  if (type !== 'F') return rows
  const taxed = rows.filter((l) => l.tax === 'gravado')
  const diff = subMoney(totals.taxable, addMoney(...taxed.map((l) => l.net)))
  const largest = taxed.reduce<(typeof rows)[number] | null>((a, l) => (!a || new Decimal(l.amount).gt(a.amount) ? l : a), null)
  if (largest) largest.net = addMoney(largest.net, diff)
  return rows
}

// Lines of a sale: product data, the tax that applies and the lot.
export function saleDrafts(items: Map<string, ItemRow>, input: SaleValues, type: SaleType, customerExempt: boolean): Draft[] {
  return input.lines.map((l, n) => {
    const item = items.get(l.itemId)
    if (!item) throw fail(`Línea ${n + 1}: el producto no existe.`, 'item_invalid', 400)
    if (!item.isActive) throw fail(`Línea ${n + 1}: el producto ${item.code} está inactivo.`, 'item_inactive')
    if (item.tracksLots && !l.lotNo) throw fail(`Línea ${n + 1}: indique el lote de ${item.code}.`, 'lot_required', 400)
    // An export is taxed at 0 %: every line goes in the same column.
    const tax = type === 'E' ? 'gravado' : l.tax ?? (customerExempt ? 'exento' : item.tax)
    return {
      item, code: item.code, description: l.description ?? item.name, unitCode: item.unitCode, isService: item.isService,
      quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, tax, lotNo: item.isService ? null : l.lotNo, originalLineId: null,
    }
  })
}

export const isZero = (v: Decimal.Value) => new Decimal(v).isZero()
export const money = toMoney
