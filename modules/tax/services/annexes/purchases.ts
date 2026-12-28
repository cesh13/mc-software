import { EXCLUDED_SUBJECT, addMoney } from '@accounting/shared'
import { entriesOf, type EntryRow } from '../entries-read.js'
import { cleanName, dmy, docOf, idPair, isSet } from './format.js'
import type { Annex } from './types.js'

// The four classification columns are asked since February 2024; before, '0'.
export const CLASSIFIED_SINCE = '2024-02'

function classification(r: EntryRow): string[] {
  if (r.period < CLASSIFIED_SINCE) return ['0', '0', '0', '0']
  const taxed = [r.internalTaxable, r.internmentTaxable, r.importTaxable, r.importServices].some(isSet)
  const untaxed = [r.internalExempt, r.internmentExempt, r.importExempt].some(isSet)
  const operation = r.operationType ?? (r.documentTypeCode === EXCLUDED_SUBJECT ? '1' : taxed && untaxed ? '4' : untaxed ? '2' : '1')
  return [operation, r.costClass ?? '0', r.sector ?? '0', r.costType ?? '0']
}
const CLASSIFICATION = ['Operación', 'Costo o gasto', 'Sector', 'Tipo costo/gasto', 'Anexo']

export const annex3: Annex = {
  id: '3', label: 'Anexo 3 · Compras', detail: 'Compras internas, internaciones e importaciones.',
  columns: [
    'Fecha', 'Clase', 'Tipo', 'Número', 'NIT o NRC', 'Proveedor', 'Internas exentas', 'Internac. exentas', 'Import. exentas',
    'Internas gravadas', 'Internac. gravadas', 'Import. gravadas', 'Import. servicios', 'Crédito fiscal', 'Total', 'DUI', ...CLASSIFICATION,
  ],
  build(ctx, period) {
    const entries = entriesOf(ctx, 'compras', period, period).filter((r) => r.documentTypeCode !== EXCLUDED_SUBJECT)
    const rows = entries.map((r) => {
      const id = idPair(r)
      // Fovial, Cotrans and other charges are part of the exempt amount.
      const exempt = addMoney(r.internalExempt, r.fovial, r.cotrans, r.otherTaxes)
      const bases = [exempt, r.internmentExempt, r.importExempt, r.internalTaxable, r.internmentTaxable, r.importTaxable, r.importServices]
      const customs = r.documentTypeCode === '12' || r.documentTypeCode === '13'
      return [
        dmy(r.documentDate), customs ? '3' : r.documentClass, r.documentTypeCode, docOf(r).number, id.nit, cleanName(r.partyName),
        ...bases, addMoney(r.internalVat, r.importVat), addMoney(...bases), id.dui, ...classification(r), '3',
      ]
    })
    return { rows, entries }
  },
}

export const annex5: Annex = {
  id: '5', label: 'Anexo 5 · Compras a sujetos excluidos', detail: 'Facturas de sujeto excluido emitidas por la empresa.',
  columns: ['Tipo id.', 'Número id.', 'Nombre', 'Fecha', 'Serie', 'Número', 'Monto', 'IVA retenido 13 %', ...CLASSIFICATION],
  build(ctx, period) {
    const entries = entriesOf(ctx, 'compras', period, period).filter((r) => r.documentTypeCode === EXCLUDED_SUBJECT)
    const rows = entries.map((r) => {
      const id = idPair(r)
      const d = docOf(r)
      return [
        id.nit.length === 14 ? '1' : id.dui ? '2' : '3', id.dui || id.nit, cleanName(r.partyName), dmy(r.documentDate),
        d.series, d.number, r.excludedAmount, r.excludedVat, ...classification(r), '5',
      ]
    })
    return { rows, entries }
  },
}
