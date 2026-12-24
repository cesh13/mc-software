// What the VAT books accept: from other modules (`taxBooks`) and from the screens.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { isMoney, toMoney } from './money.js'
import { isIsoDate, isPeriod } from './period.js'
import { TAX_AMOUNTS, TAX_AMOUNT_KEYS, TAX_BOOKS, TAX_BOOK_LABELS, TAX_SOURCES, type TaxAmountKey, type TaxAmounts, type TaxBook } from './tax.js'
import {
  COST_CLASSES, COST_SECTORS, COST_TYPES, DTE_CLASS, EXCLUDED_SUBJECT, INCOME_TYPES, PURCHASE_OPERATION_TYPES, SALE_OPERATION_TYPES, taxDocumentType,
} from './tax-catalogs.js'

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

export const taxVoidInput = z.object({
  kind: z.enum(['error', 'anulado', 'extraviado'], { error: 'Indique por qué se anula.' }),
  reason: z.string().trim().min(3, 'Escriba el motivo.').max(250),
})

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

// Corrects the NRC or NIT of a third party in its documents ("Cambiar el No. de Registro").
export const taxReassignInput = z.object({
  // NRC, NIT or DUI as written in the documents.
  from: z.string().trim().min(3, 'Escriba el NRC, NIT o DUI que tienen los documentos.').max(25),
  partyId: z.string({ error: 'Elija el cliente o proveedor correcto.' }).min(1, 'Elija el cliente o proveedor correcto.'),
  dryRun: z.boolean().default(true),
})
export type TaxReassignResult = {
  dryRun: boolean; changed: number; to: string
  periods: { book: TaxBook; period: string; count: number; status: 'cambia' | 'cerrado' | 'otro_modulo' }[]
}
