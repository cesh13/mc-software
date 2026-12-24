// Sales documents (module sales, docs/sistema/modulos-y-orden.md §3.1). Browser-safe.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import type { DteStatus } from './dte.js'
import { addMoney, subMoney, toMoney, type Money } from './money.js'
import { isIsoDate } from './period.js'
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

// ── Requests ────────────────────────────────────────────────────────────
const date = z.string().refine(isIsoDate, 'Fecha inválida.')
const qty = z.string().regex(/^\d+(\.\d{1,5})?$/, 'Cantidad inválida.').refine((v) => new Decimal(v).gt(0), 'La cantidad debe ser mayor que cero.')
const price = z.string().regex(/^\d+(\.\d{1,5})?$/, 'Precio inválido.')
const pct = z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, 'Descuento inválido.').refine((v) => new Decimal(v).lte(100), 'El descuento no puede pasar de 100 %.')
const amount = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Monto inválido.')
const text = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`).transform((v) => v || null).nullish().transform((v) => v ?? null)

const header = {
  seriesId: z.string().min(1, 'Elija la serie.'),
  date,
  // Generated by the screen: sending the same document twice does not duplicate it.
  clientRef: z.string().trim().min(8).max(64).optional(),
  notes: text(500),
}

const payment = {
  paymentCode: z.string().regex(/^\d{2}$/, 'Forma de pago inválida.').default('01'),
  paymentRef: text(50),
}

export const saleInput = z.object({
  ...header, ...payment,
  partyId: z.string().nullish().transform((v) => v || null),
  // Consumidor final without a card in the catalog.
  customerName: text(200),
  customerDocument: text(25),
  condition: z.enum(SALE_CONDITIONS, { error: 'Indique contado o crédito.' }),
  creditDays: z.number().int().min(0).max(365).nullish().transform((v) => v ?? null),
  warehouseId: z.string().min(1, 'Elija la bodega.'),
  salespersonId: z.string().nullish().transform((v) => v || null),
  purchaseOrder: text(30),
  lines: z.array(z.object({
    itemId: z.string().min(1, 'Elija el producto.'),
    description: text(500),
    quantity: qty,
    unitPrice: price,
    discountPct: pct.default('0'),
    tax: z.enum(LINE_TAXES).optional(),
    lotNo: text(40),
  })).min(1, 'Agregue al menos un producto.').max(500),
  export: z.object({
    itemKind: z.enum(['1', '2', '3']).default('1'),
    customsOffice: text(2), regimeType: text(10), regime: text(13), incoterm: text(2),
    freight: amount.default('0'), insurance: amount.default('0'),
  }).nullish().transform((v) => v ?? null),
  // The user saw the credit warning and continues.
  acceptCreditWarning: z.boolean().default(false),
  allowNegative: z.boolean().default(false),
})
export type SaleInput = z.input<typeof saleInput>
export type SaleValues = z.output<typeof saleInput>

export const creditNoteInput = z.object({
  ...header,
  originalId: z.string().min(1, 'Elija el documento que se corrige.'),
  reason: z.enum(CREDIT_REASONS, { error: 'Elija el motivo.' }),
  lines: z.array(z.object({
    lineId: z.string().min(1),
    quantity: qty,
    // Rebaja: how much each unit goes down. Omitted on returns: the original price.
    unitPrice: price.optional(),
  })).min(1, 'Indique qué se acredita.'),
})
export type CreditNoteInput = z.input<typeof creditNoteInput>
export type CreditNoteValues = z.output<typeof creditNoteInput>

export const debitNoteInput = z.object({
  ...header,
  originalId: z.string().min(1, 'Elija el documento que se corrige.'),
  lines: z.array(z.object({
    description: z.string().trim().min(3, 'Escriba el concepto.').max(500),
    amount: amount.refine((v) => new Decimal(v).gt(0), 'El monto debe ser mayor que cero.'),
    tax: z.enum(LINE_TAXES).default('gravado'),
  })).min(1, 'Agregue al menos un concepto.').max(50),
})
export type DebitNoteInput = z.input<typeof debitNoteInput>
export type DebitNoteValues = z.output<typeof debitNoteInput>

export const VOID_KINDS = { '1': 'Error en la información del documento', '2': 'Se rescindió la operación', '3': 'Otro motivo' } as const
export const saleVoidInput = z.object({
  reason: z.string().trim().min(5, 'Escriba el motivo (al menos 5 letras).').max(200),
  kind: z.enum(['1', '2', '3']).default('2'),
  // Document that replaces it (kinds 1 and 3).
  replacementId: z.string().nullish().transform((v) => v || null),
  requester: z.object({ name: z.string().trim().min(3).max(100), docType: z.string().length(2), docNumber: z.string().trim().min(5).max(20) }).nullish(),
})
export type SaleVoidInput = z.input<typeof saleVoidInput>

export const saleSeriesInput = z.object({
  code: z.string().trim().min(1, 'El código es obligatorio.').max(10),
  name: z.string().trim().min(1, 'El nombre es obligatorio.').max(80),
  type: z.enum(SALE_TYPES, { error: 'Elija el tipo de documento.' }),
  prefix: z.string().trim().max(10).default(''),
  nextNumber: z.number().int().min(1).default(1),
  // Establishment and point of sale registered with Hacienda.
  establishmentId: z.string().nullish().transform((v) => v || null),
})
export type SaleSeriesInput = z.input<typeof saleSeriesInput>

export const itemSaleInput = z.object({
  salesAccountId: z.string().nullish().transform((v) => v || null),
  tax: z.enum(LINE_TAXES).default('gravado'),
  unitCode: z.string().regex(/^\d{1,2}$/, 'Unidad inválida.').default('59'),
  // Without VAT, on the general list.
  price: price.nullish().transform((v) => v || null),
})
export type ItemSaleInput = z.input<typeof itemSaleInput>

export const priceListInput = z.object({
  code: z.string().trim().min(1, 'El código es obligatorio.').max(10),
  name: z.string().trim().min(1, 'El nombre es obligatorio.').max(80),
})
export const priceInput = z.object({ itemId: z.string().min(1), price, validFrom: date })

// ── Responses ───────────────────────────────────────────────────────────
export type SaleStatus = 'emitido' | 'anulado'
export type SaleSeries = {
  id: string; code: string; name: string; type: SaleType; prefix: string; nextNumber: number
  establishmentId: string | null; isActive: boolean
}
export type SaleItem = {
  id: string; code: string; name: string; unit: string; isService: boolean; tracksLots: boolean
  salesAccountId: string | null; tax: LineTax; unitCode: string; price: string | null
}
export type SaleCustomer = {
  name: string; nrc: string | null; nit: string | null; dui: string | null; address: string | null
  email: string | null; phone: string | null; otherDocument?: string | null
}
export type SaleLine = {
  id: string; lineNo: number; itemId: string | null; code: string | null; description: string; unitCode: string
  quantity: string; unitPrice: string; discountPct: string; discount: Money; amount: Money; vat: Money; tax: LineTax
  lotNo: string | null; originalLineId: string | null
  // Units already credited by valid credit notes.
  returnedQty?: string
  unitCost?: string | null; totalCost?: Money | null
}
export type SaleSummary = {
  id: string; type: SaleType; number: string; date: string; dueDate: string | null; condition: SaleCondition
  partyId: string | null; customerName: string; total: Money; vat: Money; status: SaleStatus; dteState: string | null
}
export type SaleDocument = SaleSummary & SaleTotals & {
  seriesId: string; time: string; customer: SaleCustomer; warehouseId: string | null; salespersonId: string | null; purchaseOrder: string | null
  paymentCode: string; paymentRef: string | null; notes: string | null; originalId: string | null; originalNumber: string | null
  reason: CreditReason | null; entryId: string | null; voidReason: string | null; voidedAt: string | null
  // The electronic document; null when the empresa does not use them.
  dte: DteStatus | null
  totalCost?: Money; createdAt: string; lines: SaleLine[]; related: SaleSummary[]
}
export type SaleReportRow = { key: string; label: string; count: number; taxable: Money; exempt: Money; vat: Money; total: Money; cost?: Money; profit?: Money }
