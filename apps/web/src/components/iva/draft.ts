import {
  DTE_CLASS, EXCLUDED_SUBJECT, percentOf, purchaseTaxes, saleTaxes, taxTotal, taxTypesOf,
  type Party, type TaxAmountKey, type TaxAmounts, type TaxEntry, type TaxEntryInput, type TaxEntryValues, type TaxRates,
} from '@accounting/shared'
import type { SupplierValue } from '@/components/terceros/SupplierPicker'
import { belongsTo, KINDS, type Kind } from './kinds'

const TEXTS = [
  'number', 'numberTo', 'resolution', 'series', 'name', 'nrc', 'nit', 'dui', 'generationCode', 'controlNo', 'seal', 'generationCodeTo',
  'controlNoTo', 'withholdingNumber', 'withholdingSeries', 'withholdingResolution', 'withholdingDate', 'operationType', 'costClass', 'sector',
  'costType', 'incomeType', 'incomeCode', 'concept',
] as const
export type TextKey = (typeof TEXTS)[number]

// What the form holds: every field as text, so nothing typed is lost.
export type Draft = Record<TextKey, string> & {
  typeCode: string; documentClass: string; documentDate: string; party: SupplierValue; partyId: string | null; amounts: TaxAmounts
}

export const typesOf = (kind: Kind) => taxTypesOf(KINDS[kind].book).filter((t) => belongsTo(kind, t.code))

const blank = () => Object.fromEntries(TEXTS.map((k) => [k, ''])) as Record<TextKey, string>
export const emptyDraft = (kind: Kind, date: string): Draft => ({
  ...blank(), typeCode: kind === 'renta' ? '99' : typesOf(kind)[0]!.code, documentClass: kind === 'renta' ? '1' : DTE_CLASS, documentDate: date,
  party: { text: '', party: null }, partyId: null, amounts: {},
})

export function draftOf(e: TaxEntry): Draft {
  const texts = blank()
  for (const k of TEXTS) {
    const v = k === 'name' ? e.partyName : k === 'nrc' ? e.partyNrc : k === 'nit' ? e.partyNit : k === 'dui' ? e.partyDui : e[k]
    texts[k] = v ?? ''
  }
  return {
    ...texts, typeCode: e.documentTypeCode, documentClass: e.documentClass, documentDate: e.documentDate,
    party: { text: '', party: null }, partyId: e.partyId, amounts: e.amounts,
  }
}

// What the API read from the JSON of a DTE.
export function draftOfValues(v: TaxEntryValues): Draft {
  const c = v.classification
  return {
    ...blank(), number: v.number, name: v.partySnapshot.name ?? '', nrc: v.partySnapshot.nrc ?? '', nit: v.partySnapshot.nit ?? '',
    dui: v.partySnapshot.dui ?? '', generationCode: v.dte?.generationCode ?? '', controlNo: v.dte?.controlNo ?? '', seal: v.dte?.seal ?? '',
    operationType: c?.operationType ?? '', costClass: c?.costClass ?? '', sector: c?.sector ?? '', costType: c?.costType ?? '',
    typeCode: v.documentTypeCode, documentClass: v.documentClass, documentDate: v.documentDate,
    party: { text: '', party: null }, partyId: v.partyId, amounts: v.amounts,
  }
}

export const withParty = (d: Draft, value: SupplierValue): Draft => {
  const p = value.party
  if (!p) return { ...d, party: value, partyId: null }
  return { ...d, party: value, partyId: p.id, name: p.name, nrc: p.nrc ?? '', nit: p.nit ?? '', dui: p.dui ?? '' }
}

// Changes one amount and works out the ones that depend on it. Results stay
// editable: the document received is the one that counts.
export function withAmount(d: Draft, key: TaxAmountKey, value: string, rates: TaxRates | undefined, party: Party | null): Draft {
  const amounts: TaxAmounts = { ...d.amounts, [key]: value }
  if (rates) {
    const op = { taxable: value, otherIsLarge: party?.isLargeTaxpayer ?? false }
    if (key === 'internalTaxable') {
      const t = purchaseTaxes(op, rates)
      Object.assign(amounts, { internalVat: t.vat, vatWithheld: t.vatWithheld, vatPerceived: t.vatPerceived })
    }
    if (key === 'taxable') Object.assign(amounts, saleTaxes(op, rates))
    if (key === 'importTaxable') amounts.importVat = percentOf(value, rates.vatRate)
    if (key === 'incomeBase' || key === 'excludedAmount') amounts.incomeTaxWithheld = percentOf(value, rates.incomeTaxRate)
  }
  return { ...d, amounts }
}

export const totalOf = (kind: Kind, d: Draft) => taxTotal(KINDS[kind].book, d.amounts)

export function toInput(kind: Kind, d: Draft, period: string): TaxEntryInput {
  const { book } = KINDS[kind]
  const allowed = new Set(KINDS[kind].groups.flatMap((g) => g.rows.flat()).map((x) => x.key))
  return {
    book, documentDate: d.documentDate, period: book === 'compras' ? period : undefined, documentTypeCode: d.typeCode,
    documentClass: d.documentClass as TaxEntryInput['documentClass'], number: d.number || d.controlNo, numberTo: d.numberTo,
    resolution: d.resolution, series: d.series, partyId: d.partyId,
    partySnapshot: { name: d.name, nrc: d.nrc, nit: d.nit, dui: d.dui },
    amounts: Object.fromEntries(Object.entries(d.amounts).filter(([k]) => allowed.has(k as TaxAmountKey))),
    dte: d.documentClass === DTE_CLASS
      ? { generationCode: d.generationCode, controlNo: d.controlNo, seal: d.seal, generationCodeTo: d.generationCodeTo, controlNoTo: d.controlNoTo } : null,
    withholding: d.withholdingNumber
      ? { number: d.withholdingNumber, series: d.withholdingSeries, resolution: d.withholdingResolution, date: d.withholdingDate || null } : null,
    classification: {
      operationType: d.operationType || null, costClass: d.costClass || null, sector: d.sector || null, costType: d.costType || null,
      incomeType: d.incomeType || null,
    },
    incomeCode: d.incomeCode || null, concept: d.concept,
  }
}

export const isExcluded = (d: Draft) => d.typeCode === EXCLUDED_SUBJECT
