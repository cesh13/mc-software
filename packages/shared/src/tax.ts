// Contract `taxBooks` and catalogs of the VAT books (docs/sistema/contratos.md §5).
// Browser-safe. Codes are the ones Hacienda publishes for the F07 v14 annexes.
import { ZERO, addMoney, type Money } from './money.js'
import type { TaxDocumentClass } from './tax-catalogs.js'

export const TAX_BOOKS = ['compras', 'ventas_contribuyente', 'ventas_consumidor', 'renta_retenida'] as const
export type TaxBook = (typeof TAX_BOOKS)[number]

export const TAX_BOOK_LABELS: Record<TaxBook, string> = {
  compras: 'Compras',
  ventas_contribuyente: 'Ventas a contribuyentes',
  ventas_consumidor: 'Ventas a consumidor final',
  renta_retenida: 'Renta retenida',
}

// Modules that register their documents. 'manual' and 'archivo' belong to `tax`.
export const TAX_SOURCES = ['cxp', 'ventas', 'bancos', 'gl'] as const
export type TaxSource = (typeof TAX_SOURCES)[number]
export const TAX_ENTRY_SOURCES = [...TAX_SOURCES, 'manual', 'archivo', 'importado'] as const
export type TaxEntrySource = (typeof TAX_ENTRY_SOURCES)[number]

// Amount columns of each book. Always positive: a nota de crédito subtracts
// because of its type, never because of its sign.
export const TAX_AMOUNTS = {
  compras: [
    'internalExempt', 'internmentExempt', 'importExempt',
    'internalTaxable', 'internmentTaxable', 'importTaxable', 'importServices',
    'internalVat', 'importVat',
    'vatPerceived', // charged to the empresa by a large supplier
    'vatWithheld', // withheld by the empresa from the supplier
    'vatAdvance', // 2 % anticipo charged to the empresa
    'vatWithheldFull', // 13 % withheld by the empresa (annex 12)
    'cotrans', 'fovial', 'otherTaxes',
    'excludedAmount', 'excludedVat', // sujeto excluido (type 14)
    'incomeTaxWithheld',
  ],
  ventas_contribuyente: [
    'exempt', 'nonSubject', 'taxable', 'vat', 'thirdParty', 'thirdPartyVat',
    'vatPerceived', // charged by the empresa to the customer
    'vatWithheld', // withheld by the customer from the empresa
    'vatAdvance', // 2 % anticipo charged by the empresa (annex 11)
  ],
  ventas_consumidor: [
    'exempt', 'exemptNonProportional', 'nonSubject',
    'taxableGross', // includes VAT
    'exportsInside', 'exportsOutside', 'exportServices', 'freeZone', 'thirdParty', 'vatWithheld',
  ],
  renta_retenida: ['incomeBase', 'incomeTaxWithheld'],
} as const satisfies Record<TaxBook, readonly string[]>

export type TaxAmountKey = (typeof TAX_AMOUNTS)[TaxBook][number]
export type TaxAmounts = Partial<Record<TaxAmountKey, Money>>
export const TAX_AMOUNT_KEYS = [...new Set(Object.values(TAX_AMOUNTS).flat())] as TaxAmountKey[]

// Columns left out of the document total (iva64/business-rules §6.2, §8.2).
const NOT_IN_TOTAL: Record<TaxBook, readonly TaxAmountKey[]> = {
  compras: ['vatWithheld', 'vatWithheldFull', 'vatAdvance', 'excludedVat', 'incomeTaxWithheld'],
  ventas_contribuyente: ['vatWithheld', 'vatAdvance'],
  ventas_consumidor: ['vatWithheld'],
  renta_retenida: ['incomeTaxWithheld'],
}

export function taxTotal(book: TaxBook, amounts: TaxAmounts): Money {
  const keys = (TAX_AMOUNTS[book] as readonly TaxAmountKey[]).filter((k) => !NOT_IN_TOTAL[book].includes(k))
  return addMoney(...keys.map((k) => amounts[k] ?? ZERO))
}

// Why an entry leaves the book. 'error' was never a document; the other two are
// reported in the annex of anulados y extraviados.
export const TAX_VOID_KINDS = { error: 'Error de digitación', anulado: 'Documento anulado o invalidado', extraviado: 'Documento extraviado' } as const
export type TaxVoidKind = keyof typeof TAX_VOID_KINDS

export type TaxEntry = {
  id: string
  book: TaxBook
  period: string
  documentDate: string
  documentTypeCode: string
  documentClass: TaxDocumentClass
  number: string
  numberTo: string | null
  resolution: string | null
  series: string | null
  partyId: string | null
  partyName: string | null
  partyNrc: string | null
  partyNit: string | null
  partyDui: string | null
  amounts: Record<TaxAmountKey, Money>
  total: Money
  generationCode: string | null
  controlNo: string | null
  seal: string | null
  generationCodeTo: string | null
  controlNoTo: string | null
  withholdingNumber: string | null
  withholdingSeries: string | null
  withholdingResolution: string | null
  withholdingDate: string | null
  operationType: string | null
  costClass: string | null
  sector: string | null
  costType: string | null
  incomeType: string | null
  incomeCode: string | null
  concept: string | null
  sourceModule: TaxEntrySource
  sourceRef: string | null
  glEntryId: string | null
  status: 'activo' | 'anulado'
  voidKind: TaxVoidKind | null
  voidReason: string | null
  createdAt: string
  updatedAt: string
}
