import { DTE_CLASS, type Money } from '@accounting/shared'
import type { EntryRow } from '../entries-read.js'

// Text rules of the F07 v14 manual (700-DGII-MN-2021-26031, section II): no
// dashes in numbers, dd/mm/aaaa, no headings, semicolon between columns.

export const noDash = (v: string | null | undefined): string => (v ?? '').replace(/[-/\s]/g, '')
export const dmy = (iso: string): string => iso.split('-').reverse().join('/')

// A semicolon or a line break inside a name would shift the columns.
export const cleanName = (v: string | null | undefined): string =>
  (v ?? '').toUpperCase().normalize('NFD').replace(/N\u0303/g, 'Ñ').replace(/[\u0300-\u036f]/g, '')
    .replace(/[;"\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim()

const cell = (v: string) => v.replace(/[;\r\n]/g, ' ')
export const toCsv = (rows: string[][]): string => rows.map((r) => `${r.map(cell).join(';')}\r\n`).join('')

// Either NIT/NRC or DUI, never both. A 9-digit NIT is a DUI (homologated).
export function idPair(r: EntryRow): { nit: string; dui: string } {
  const nit = noDash(r.partyNit)
  if (nit.length === 14) return { nit, dui: '' }
  if (r.partyNrc) return { nit: noDash(r.partyNrc), dui: '' }
  const dui = noDash(r.partyDui) || (nit.length === 9 ? nit : '')
  return dui ? { nit: '', dui } : { nit, dui: '' }
}

type Doc = { resolution: string; series: string; number: string }

// A DTE is identified by control number, reception seal and generation code. The
// manual swaps the first and the last for documents before November 2022.
const DTE_ORDER_SINCE = '2022-11-01'

export function docOf(r: EntryRow): Doc {
  if (r.documentClass !== DTE_CLASS) {
    return { resolution: noDash(r.resolution), series: noDash(r.series), number: noDash(r.number) }
  }
  const [resolution, number] = r.documentDate < DTE_ORDER_SINCE ? [r.generationCode, r.controlNo] : [r.controlNo, r.generationCode]
  return { resolution: noDash(resolution), series: noDash(r.seal), number: noDash(number) }
}

export const withholdingDoc = (r: EntryRow): Doc & { date: string } => ({
  resolution: noDash(r.withholdingResolution), series: noDash(r.withholdingSeries), number: noDash(r.withholdingNumber),
  date: dmy(r.withholdingDate ?? r.documentDate),
})

export const isSet = (v: Money): boolean => !/^-?0*\.?0*$/.test(v)
