import {
  EXCLUDED_SUBJECT, ZERO, addMoney, splitGross, taxRangeQuery,
  type BookGroup, type BookReport, type BookRow, type Money, type TaxBook,
} from '@accounting/shared'
import type { z } from 'zod'
import { settingsOf, type Ctx } from '../lib/context.js'
import { consumerDays } from './consumer-days.js'
import { entriesOf, type EntryRow } from './entries-read.js'
import { addAll, isCredit, signed, sumOf, type Key } from './sums.js'

type Column = { key: string; label: string; of: Key[] }
type Group = { key: string; label: string }

// Columns in the order of the printed books of the old system (iva64/business-rules §12).
const COLUMNS: Record<TaxBook, Column[]> = {
  compras: [
    { key: 'exemptInternal', label: 'Exentas internas', of: ['internalExempt'] },
    { key: 'exemptImport', label: 'Exentas importaciones', of: ['internmentExempt', 'importExempt'] },
    { key: 'taxableInternal', label: 'Gravadas internas', of: ['internalTaxable'] },
    { key: 'taxableImport', label: 'Gravadas importaciones', of: ['internmentTaxable', 'importTaxable', 'importServices'] },
    { key: 'vatInternal', label: 'IVA crédito fiscal', of: ['internalVat'] },
    { key: 'vatImport', label: 'IVA importaciones', of: ['importVat'] },
    { key: 'other', label: 'Fovial, Cotrans y otros', of: ['fovial', 'cotrans', 'otherTaxes'] },
    { key: 'perceived', label: 'Percibido', of: ['vatPerceived'] },
    { key: 'withheld', label: 'Retenido', of: ['vatWithheld'] },
    { key: 'withheldFull', label: 'Retención 13 %', of: ['vatWithheldFull'] },
    { key: 'advance', label: 'Anticipo a cuenta', of: ['vatAdvance'] },
    { key: 'excluded', label: 'Sujetos excluidos', of: ['excludedAmount'] },
    { key: 'total', label: 'Total', of: ['total'] },
  ],
  ventas_contribuyente: [
    { key: 'exempt', label: 'Exentas', of: ['exempt'] },
    { key: 'nonSubject', label: 'No sujetas', of: ['nonSubject'] },
    { key: 'taxable', label: 'Gravadas', of: ['taxable'] },
    { key: 'vat', label: 'Débito fiscal', of: ['vat'] },
    { key: 'third', label: 'A cuenta de terceros', of: ['thirdParty', 'thirdPartyVat'] },
    { key: 'perceived', label: 'Percibido', of: ['vatPerceived'] },
    { key: 'withheld', label: 'Retenido', of: ['vatWithheld'] },
    { key: 'advance', label: 'Anticipo a cuenta', of: ['vatAdvance'] },
    { key: 'total', label: 'Total', of: ['total'] },
  ],
  ventas_consumidor: [
    { key: 'exempt', label: 'Exentas', of: ['exempt', 'exemptNonProportional'] },
    { key: 'nonSubject', label: 'No sujetas', of: ['nonSubject'] },
    { key: 'gross', label: 'Gravadas (con IVA)', of: ['taxableGross'] },
    { key: 'exports', label: 'Exportaciones', of: ['exportsInside', 'exportsOutside', 'exportServices', 'freeZone'] },
    { key: 'third', label: 'A cuenta de terceros', of: ['thirdParty'] },
    { key: 'total', label: 'Total del día', of: ['total'] },
  ],
  renta_retenida: [
    { key: 'base', label: 'Monto sujeto', of: ['incomeBase', 'excludedAmount', 'internalTaxable'] },
    { key: 'income', label: 'Renta retenida', of: ['incomeTaxWithheld'] },
  ],
}

const PURCHASE_GROUPS: Group[] = [
  { key: 'C', label: 'Compras' }, { key: 'G', label: 'Gastos' }, { key: 'P', label: 'Sin clasificar' },
  { key: 'X', label: 'Sujetos excluidos' }, { key: 'D', label: 'Notas de débito' }, { key: 'N', label: 'Notas de crédito' },
]
const SALE_GROUPS: Group[] = [
  { key: 'V', label: 'Ventas' }, { key: 'D', label: 'Notas de débito' }, { key: 'N', label: 'Notas de crédito' },
]

export function groupOf(r: EntryRow): string {
  if (isCredit(r)) return 'N'
  if (r.documentTypeCode === '06') return 'D'
  if (r.book !== 'compras') return 'V'
  if (r.documentTypeCode === EXCLUDED_SUBJECT) return 'X'
  return r.costClass === '1' ? 'C' : r.costClass === '2' ? 'G' : 'P'
}

const amountsOf = (rows: EntryRow[], columns: Column[]) =>
  Object.fromEntries(columns.map((c) => [c.key, addMoney(ZERO, ...rows.map((r) => signed(r, ...c.of)))])) as Record<string, Money>

function lineOf(first: EntryRow, last: EntryRow, rows: EntryRow[], columns: Column[]): BookRow {
  const to = last.numberTo ?? last.number
  return {
    id: first.id, date: first.documentDate, typeCode: first.documentTypeCode, prefix: groupOf(first), number: first.number,
    numberTo: to === first.number ? null : to, nrc: first.partyNrc, idNumber: first.partyNit ?? first.partyDui, name: first.partyName,
    period: first.period, amounts: amountsOf(rows, columns),
  }
}

// VAT of consumidor final: once on the total of each month, as it is declared.
export function consumerVat(ctx: Ctx, rows: EntryRow[]): { gross: Money; net: Money; vat: Money } {
  const months = [...new Set(rows.map((r) => r.period))].map((period) => {
    const gross = sumOf(rows.filter((r) => r.period === period), 'taxableGross')
    return { gross, ...splitGross(gross, settingsOf(ctx).get<string>('tax', 'vatRate', `${period}-01`)) }
  })
  const add = (k: 'gross' | 'net' | 'vat') => addMoney(ZERO, ...months.map((m) => m[k]))
  return { gross: add('gross'), net: add('net'), vat: add('vat') }
}

// Renta withheld lives in its own book and in the facturas de sujeto excluido.
export function incomeEntries(ctx: Ctx, from: string, to: string, partyId?: string): EntryRow[] {
  const purchases = entriesOf(ctx, 'compras', from, to, partyId).filter((r) => r.incomeTaxWithheld !== ZERO)
  return [...entriesOf(ctx, 'renta_retenida', from, to, partyId), ...purchases]
    .sort((a, b) => a.documentDate.localeCompare(b.documentDate) || a.number.localeCompare(b.number))
}

export function bookReport(ctx: Ctx, book: TaxBook, q: z.output<typeof taxRangeQuery>): BookReport {
  const columns = COLUMNS[book]
  const entries = book === 'renta_retenida' ? incomeEntries(ctx, q.from, q.to, q.partyId) : entriesOf(ctx, book, q.from, q.to, q.partyId)
  const rows = book === 'ventas_consumidor'
    ? consumerDays(entries).map((d) => lineOf(d.first, d.last, d.rows, columns))
    : entries.map((r) => lineOf(r, r, [r], columns))
  const keys = columns.map((c) => c.key)
  // The book of contribuyentes also closes with the consumidor final block.
  const consumer = book === 'ventas_consumidor' ? entries
    : book === 'ventas_contribuyente' && !q.partyId ? entriesOf(ctx, 'ventas_consumidor', q.from, q.to) : null
  const groups = (book === 'compras' ? PURCHASE_GROUPS : book === 'renta_retenida' ? [] : SALE_GROUPS)
    .map((g): BookGroup => {
      const own = entries.filter((r) => groupOf(r) === g.key)
      return { ...g, count: own.length, totals: amountsOf(own, columns) }
    })
    .filter((g) => g.count > 0)
  return {
    book, from: q.from, to: q.to, columns: columns.map(({ key, label }) => ({ key, label })), rows, groups,
    totals: addAll(rows.map((r) => r.amounts), keys),
    consumerVat: consumer
      ? { vatRate: settingsOf(ctx).get<string>('tax', 'vatRate', `${q.to}-01`), ...consumerVat(ctx, consumer) } : null,
  }
}
