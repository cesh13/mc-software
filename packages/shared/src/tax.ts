// Contract `taxBooks` and catalogs of the VAT books (docs/sistema/contratos.md §5).
// Browser-safe. Codes are the ones Hacienda publishes for the F07 v14 annexes.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { ZERO, addMoney, isMoney, toMoney, type Money } from './money.js'
import { isIsoDate, isPeriod } from './period.js'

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
    'cotrans', 'fovial', 'otherTaxes',
    'excludedAmount', 'excludedVat', // sujeto excluido (type 14)
    'incomeTaxWithheld',
  ],
  ventas_contribuyente: [
    'exempt', 'nonSubject', 'taxable', 'vat', 'thirdParty', 'thirdPartyVat',
    'vatPerceived', // charged by the empresa to the customer
    'vatWithheld', // withheld by the customer from the empresa
    'vatAdvance',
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
  compras: ['vatWithheld', 'vatAdvance', 'excludedVat', 'incomeTaxWithheld'],
  ventas_contribuyente: ['vatWithheld', 'vatAdvance'],
  ventas_consumidor: ['vatWithheld'],
  renta_retenida: ['incomeTaxWithheld'],
}

export function taxTotal(book: TaxBook, amounts: TaxAmounts): Money {
  const keys = (TAX_AMOUNTS[book] as readonly TaxAmountKey[]).filter((k) => !NOT_IN_TOTAL[book].includes(k))
  return addMoney(...keys.map((k) => amounts[k] ?? ZERO))
}

// ── Document types and classes ──────────────────────────────────────────
export type TaxDocumentType = { code: string; name: string; sign: 1 | -1; books: readonly TaxBook[] }

export const TAX_DOCUMENT_TYPES: readonly TaxDocumentType[] = [
  { code: '01', name: 'Factura de consumidor final', sign: 1, books: ['ventas_consumidor'] },
  { code: '02', name: 'Factura de venta simplificada', sign: 1, books: ['ventas_consumidor'] },
  { code: '03', name: 'Comprobante de crédito fiscal', sign: 1, books: ['compras', 'ventas_contribuyente', 'renta_retenida'] },
  { code: '05', name: 'Nota de crédito', sign: -1, books: ['compras', 'ventas_contribuyente', 'ventas_consumidor'] },
  { code: '06', name: 'Nota de débito', sign: 1, books: ['compras', 'ventas_contribuyente', 'ventas_consumidor'] },
  { code: '07', name: 'Comprobante de retención', sign: 1, books: ['renta_retenida'] },
  { code: '10', name: 'Tiquete de máquina registradora', sign: 1, books: ['ventas_consumidor'] },
  { code: '11', name: 'Factura de exportación', sign: 1, books: ['compras', 'ventas_consumidor'] },
  { code: '12', name: 'Declaración de mercancías', sign: 1, books: ['compras'] },
  { code: '13', name: 'Mandamiento de ingreso', sign: 1, books: ['compras'] },
  { code: '14', name: 'Factura de sujeto excluido', sign: 1, books: ['compras'] },
  { code: '99', name: 'Recibo u otro comprobante', sign: 1, books: ['renta_retenida'] },
]
export const taxDocumentType = (code: string) => TAX_DOCUMENT_TYPES.find((t) => t.code === code)
export const taxTypesOf = (book: TaxBook) => TAX_DOCUMENT_TYPES.filter((t) => t.books.includes(book))
export const EXCLUDED_SUBJECT = '14'

export const TAX_DOCUMENT_CLASSES = {
  '1': 'Impreso por imprenta o tiquete',
  '2': 'Formulario único',
  '3': 'Otros',
  '4': 'Documento tributario electrónico',
} as const
export type TaxDocumentClass = keyof typeof TAX_DOCUMENT_CLASSES
export const DTE_CLASS: TaxDocumentClass = '4'

// ── Income-tax classification asked by the annexes ──────────────────────
export const PURCHASE_OPERATION_TYPES: Record<string, string> = {
  '1': 'Gravada', '2': 'No gravada', '3': 'Excluido o no constituye renta', '4': 'Mixta',
  '8': 'Informada en más de un anexo', '9': 'Institución pública u operación no deducible',
}
export const COST_CLASSES: Record<string, string> = { '1': 'Costo', '2': 'Gasto', '8': 'Informada en más de un anexo', '9': 'No aplica' }
export const COST_SECTORS: Record<string, string> = {
  '1': 'Industria', '2': 'Comercio', '3': 'Agropecuaria', '4': 'Servicios, profesiones, artes y oficios',
  '8': 'Informada en más de un anexo', '9': 'No aplica',
}
export const COST_TYPES: Record<string, string> = {
  '1': 'Gastos de venta sin donación',
  '2': 'Gastos de administración sin donación',
  '3': 'Gastos financieros sin donación',
  '4': 'Costo de artículos importados o internados',
  '5': 'Costo de artículos producidos o comprados internamente',
  '6': 'Costos indirectos de fabricación',
  '7': 'Mano de obra',
  '8': 'Informada en más de un anexo',
  '9': 'No aplica',
}
export const SALE_OPERATION_TYPES: Record<string, string> = {
  '1': 'Gravada', '2': 'No gravada o exenta', '3': 'Excluida o no constituye renta', '4': 'Mixta',
  '12': 'Ya sujeta a retención (F14 y F910)', '13': 'Sujeto pasivo excluido (art. 6 LISR)',
}
export const INCOME_TYPES: Record<string, string> = {
  '1': 'Profesiones, artes y oficios', '2': 'Actividades de servicios', '3': 'Actividades comerciales',
  '4': 'Actividades industriales', '5': 'Actividades agropecuarias', '6': 'Utilidades y dividendos',
  '7': 'Exportaciones de bienes', '8': 'Servicios realizados en el exterior y utilizados en El Salvador',
  '9': 'Exportaciones de servicios', '10': 'Otras rentas gravables',
  '12': 'Ya sujeto a retención (F14 y F910)', '13': 'Sujeto pasivo excluido (art. 6 LISR)',
}

// ── Requests ────────────────────────────────────────────────────────────
const text = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres.`).transform((v) => v || null).nullish().transform((v) => v ?? null)
const date = z.string().refine(isIsoDate, 'Fecha inválida (AAAA-MM-DD).')
const money = z.string().refine((v) => isMoney(v) && !v.startsWith('-'), 'Monto inválido: use un número positivo con dos decimales.')
  .transform((v) => toMoney(v))
const codeIn = (catalog: Record<string, string>, label: string) =>
  z.string().refine((v) => v in catalog, `${label}: código inválido.`).nullish().transform((v) => v ?? null)

const entryFields = {
  documentDate: date,
  // Month of the book. Default: the month of the document.
  period: z.string().refine(isPeriod, 'Período inválido (AAAA-MM).').optional(),
  documentTypeCode: z.string(),
  documentClass: z.enum(['1', '2', '3', '4'], { error: 'Clase de documento inválida.' }).default(DTE_CLASS),
  number: z.string().trim().min(1, 'El número de documento es obligatorio.').max(100),
  // Last number of a daily range (consumidor final, printed or manual capture).
  numberTo: text(100),
  resolution: text(100),
  series: text(100),
  partyId: z.string().nullish().transform((v) => v ?? null),
  partySnapshot: z.object({ name: text(200), nrc: text(25), nit: text(25), dui: text(25) }),
  amounts: z.partialRecord(z.enum(TAX_AMOUNT_KEYS as [TaxAmountKey, ...TaxAmountKey[]]), money),
  dte: z.object({
    generationCode: z.string().trim().min(1).max(100).transform((v) => v.toUpperCase()),
    controlNo: z.string().trim().min(1).max(100).transform((v) => v.toUpperCase()),
    seal: text(100),
    // Last document of the range.
    generationCodeTo: text(100),
    controlNoTo: text(100),
  }).nullish().transform((v) => v ?? null),
  // The comprobante de retención (type 07) that backs `vatWithheld`.
  withholding: z.object({ number: text(100), series: text(100), resolution: text(100), date: date.nullish() })
    .nullish().transform((v) => v ?? null),
  classification: z.object({
    operationType: z.string().nullish().transform((v) => v ?? null),
    costClass: codeIn(COST_CLASSES, 'Clasificación'),
    sector: codeIn(COST_SECTORS, 'Sector'),
    costType: codeIn(COST_TYPES, 'Tipo de costo o gasto'),
    incomeType: codeIn(INCOME_TYPES, 'Tipo de ingreso'),
  }).nullish().transform((v) => v ?? null),
  incomeCode: z.string().trim().regex(/^\d{2}$/, 'El código de ingreso lleva dos dígitos.').nullish().transform((v) => v ?? null),
  concept: text(250),
}

type Draft = { book: TaxBook; documentTypeCode: string; amounts: TaxAmounts; documentClass: string; dte: unknown; classification: { operationType: string | null } | null }

function checkEntry(v: Draft, ctx: z.RefinementCtx): void {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  const type = taxDocumentType(v.documentTypeCode)
  if (!type?.books.includes(v.book)) issue('documentTypeCode', `El tipo de documento no corresponde al libro de ${TAX_BOOK_LABELS[v.book].toLowerCase()}.`)
  const allowed = TAX_AMOUNTS[v.book] as readonly string[]
  for (const k of Object.keys(v.amounts)) if (!allowed.includes(k)) issue('amounts', `La columna ${k} no pertenece a este libro.`)
  if (v.book === 'compras') {
    const excluded = v.documentTypeCode === EXCLUDED_SUBJECT
    const only: readonly string[] = ['excludedAmount', 'excludedVat', 'incomeTaxWithheld']
    const wrong = Object.entries(v.amounts).some(([k, a]) => !new Decimal(a).isZero() && (excluded ? !only.includes(k) : k.startsWith('excluded')))
    if (wrong) issue('amounts', excluded ? 'Una factura de sujeto excluido solo lleva monto, IVA retenido y renta.' : 'El monto de sujeto excluido solo va en una factura de sujeto excluido.')
  }
  if (v.documentClass === DTE_CLASS && !v.dte) issue('dte', 'Escriba el código de generación y el número de control del documento electrónico.')
  const op = v.classification?.operationType
  if (op && !(op in (v.book === 'compras' ? PURCHASE_OPERATION_TYPES : SALE_OPERATION_TYPES))) issue('classification', 'Tipo de operación: código inválido.')
}

// What another module sends to `taxBooks.register`.
export const taxEntryRequest = z.object({
  book: z.enum(TAX_BOOKS), sourceModule: z.enum(TAX_SOURCES), sourceRef: z.string().min(1), glEntryId: z.string().nullish(), ...entryFields,
}).superRefine((v, ctx) => checkEntry(v as Draft, ctx))
export type TaxEntryRequest = z.input<typeof taxEntryRequest>

// Manual capture in the `tax` screens.
export const taxEntryInput = z.object({ book: z.enum(TAX_BOOKS), ...entryFields })
  .superRefine((v, ctx) => checkEntry(v as Draft, ctx))
export type TaxEntryInput = z.input<typeof taxEntryInput>
export type TaxEntryValues = z.output<typeof taxEntryInput>

// Why an entry leaves the book. 'error' was never a document; the other two are
// reported in the annex of anulados y extraviados.
export const TAX_VOID_KINDS = { error: 'Error de digitación', anulado: 'Documento anulado o invalidado', extraviado: 'Documento extraviado' } as const
export type TaxVoidKind = keyof typeof TAX_VOID_KINDS
export const taxVoidInput = z.object({
  kind: z.enum(['error', 'anulado', 'extraviado'], { error: 'Indique por qué se anula.' }),
  reason: z.string().trim().min(3, 'Escriba el motivo.').max(250),
})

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

export const taxListQuery = z.object({
  book: z.enum(TAX_BOOKS), period: z.string().refine(isPeriod, 'Período inválido (AAAA-MM).'),
  q: z.string().trim().optional(), voided: z.stringbool().default(false),
})

export const taxClassifyInput = z.object({
  ids: z.array(z.string()).min(1, 'Elija al menos un documento.').max(2000),
  operationType: codeIn({ ...PURCHASE_OPERATION_TYPES, ...SALE_OPERATION_TYPES }, 'Tipo de operación').optional(),
  costClass: codeIn(COST_CLASSES, 'Clasificación').optional(),
  sector: codeIn(COST_SECTORS, 'Sector').optional(),
  costType: codeIn(COST_TYPES, 'Tipo de costo o gasto').optional(),
  incomeType: codeIn(INCOME_TYPES, 'Tipo de ingreso').optional(),
  incomeCode: z.string().regex(/^\d{2}$/, 'El código de ingreso lleva dos dígitos.').nullable().optional(),
})
