import { DTE_CLASS, addMoney, type TaxIssue } from '@accounting/shared'
import { settingsOf, type Ctx } from '../../lib/context.js'
import { consumerDays } from '../consumer-days.js'
import { entriesOf, type EntryRow } from '../entries-read.js'
import { cleanName, dmy, docOf, idPair, isSet, noDash } from './format.js'
import type { Annex } from './types.js'

// Operation and income type are asked since January 2025; before, '0'.
const SINCE = '2025-01'

export function saleClassification(r: EntryRow, usualIncome: string): { operation: string; income: string } {
  if (r.period < SINCE) return { operation: '0', income: '0' }
  const taxed = [r.taxable, r.taxableGross, r.exportsInside, r.exportsOutside, r.exportServices, r.freeZone].some(isSet)
  const untaxed = [r.exempt, r.exemptNonProportional, r.nonSubject].some(isSet)
  const income = isSet(r.exportServices) ? '9' : isSet(r.exportsInside) || isSet(r.exportsOutside) ? '7' : usualIncome
  return { operation: r.operationType ?? (taxed && untaxed ? '4' : untaxed ? '2' : '1'), income: r.incomeType ?? income }
}
const usualIncome = (ctx: Ctx) => settingsOf(ctx).get<string>('tax', 'defaultIncomeType')

export const annex1: Annex = {
  id: '1', label: 'Anexo 1 · Ventas a contribuyentes', detail: 'Créditos fiscales, notas de crédito y notas de débito emitidos.',
  columns: [
    'Fecha', 'Clase', 'Tipo', 'Resolución', 'Serie', 'Número', 'Control interno', 'NIT o NRC', 'Cliente', 'Exentas', 'No sujetas',
    'Gravadas', 'Débito fiscal', 'Terceros no domic.', 'Débito terceros', 'Total', 'DUI', 'Operación', 'Ingreso', 'Anexo',
  ],
  build(ctx, period) {
    const entries = entriesOf(ctx, 'ventas_contribuyente', period, period)
    const usual = usualIncome(ctx)
    const rows = entries.map((r) => {
      const d = docOf(r)
      const id = idPair(r)
      const c = saleClassification(r, usual)
      return [
        dmy(r.documentDate), r.documentClass, r.documentTypeCode, d.resolution, d.series, d.number,
        r.documentClass === DTE_CLASS ? '' : d.number, id.nit, cleanName(r.partyName), r.exempt, r.nonSubject, r.taxable, r.vat,
        r.thirdParty, r.thirdPartyVat, addMoney(r.exempt, r.nonSubject, r.taxable, r.vat, r.thirdParty, r.thirdPartyVat),
        id.dui, c.operation, c.income, '1',
      ]
    })
    return { rows, entries }
  },
}

// Notas de crédito and débito are not accepted in this annex (types 01, 02, 10, 11).
const CONSUMER_TYPES = ['01', '02', '10', '11']

export const annex2: Annex = {
  id: '2', label: 'Anexo 2 · Ventas a consumidor final', detail: 'Facturas y exportaciones, resumidas por día.',
  columns: [
    'Fecha', 'Clase', 'Tipo', 'Resolución', 'Serie', 'Control del', 'Control al', 'Documento del', 'Documento al', 'Máquina reg.',
    'Exentas', 'Exentas no prop.', 'No sujetas', 'Gravadas', 'Export. Centroam.', 'Export. fuera', 'Export. servicios',
    'Zonas francas', 'Terceros no domic.', 'Total', 'Operación', 'Ingreso', 'Anexo',
  ],
  build(ctx, period) {
    const all = entriesOf(ctx, 'ventas_consumidor', period, period)
    const entries = all.filter((r) => CONSUMER_TYPES.includes(r.documentTypeCode))
    const usual = usualIncome(ctx)
    const code = (r: EntryRow) => saleClassification(r, usual)
    const rows = consumerDays(entries, (r) => `${code(r).operation}|${code(r).income}`).map(({ rows: day, first, last }) => {
      const dte = first.documentClass === DTE_CLASS
      const sum = (k: 'exempt' | 'exemptNonProportional' | 'nonSubject' | 'taxableGross' | 'exportsInside' | 'exportsOutside'
        | 'exportServices' | 'freeZone' | 'thirdParty' | 'total') => addMoney(...day.map((r) => r[k]))
      const from = dte ? noDash(first.generationCode) : noDash(first.number)
      const to = dte ? noDash(last.generationCodeTo ?? last.generationCode) : noDash(last.numberTo ?? last.number)
      const c = code(first)
      return [
        dmy(first.documentDate), first.documentClass, first.documentTypeCode,
        ...(dte ? ['N/A', 'N/A', 'N/A', 'N/A'] : [noDash(first.resolution), noDash(first.series), from, to]), from, to, '',
        sum('exempt'), sum('exemptNonProportional'), sum('nonSubject'), sum('taxableGross'), sum('exportsInside'), sum('exportsOutside'),
        sum('exportServices'), sum('freeZone'), sum('thirdParty'), sum('total'), c.operation, c.income, '2',
      ]
    })
    const issues: TaxIssue[] = all.filter((r) => !CONSUMER_TYPES.includes(r.documentTypeCode)).map((r) => ({
      entryId: r.id, document: `${r.documentTypeCode} ${r.number}`, blocking: false,
      message: 'El anexo 2 no admite notas de crédito ni de débito: el documento queda fuera del archivo.',
    }))
    return { rows, entries, issues }
  },
}
