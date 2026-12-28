import { Decimal } from 'decimal.js'
import {
  DTE_CLASS, EXCLUDED_SUBJECT, addMonths, periodOfDate, taxDocumentType, type TaxIssue,
} from '@accounting/shared'
import { taxRatesAt } from '@accounting/shared/server'
import { settingsOf, type Ctx } from '../lib/context.js'
import type { EntryRow } from './entries-read.js'
import { LATE_MONTHS } from './checks.js'
import { idPair } from './annexes/format.js'
import { CLASSIFIED_SINCE } from './annexes/purchases.js'

const TOLERANCE = '0.05'

// What Hacienda's upload would reject (blocking) or an accountant would question.
export function reviewEntry(ctx: Ctx, r: EntryRow): TaxIssue[] {
  const out: TaxIssue[] = []
  const document = `${taxDocumentType(r.documentTypeCode)?.name ?? r.documentTypeCode} ${r.number}`
  const add = (message: string, blocking = true) => out.push({ entryId: r.id, document, message, blocking })
  const id = idPair(r)

  if (r.book !== 'ventas_consumidor') {
    if (!id.nit && !id.dui) add('Falta el NIT, NRC o DUI.')
    if (!r.partyName) add('Falta el nombre.')
  }
  if (r.documentClass === DTE_CLASS) {
    if (!r.generationCode) add('Falta el código de generación.')
    if (!r.seal && r.book !== 'ventas_consumidor') add('Falta el sello de recepción de Hacienda.', r.book === 'ventas_contribuyente')
  }
  if (r.book === 'compras' && r.period >= CLASSIFIED_SINCE && (!r.costClass || !r.sector || !r.costType)) {
    add('Falta clasificar: costo o gasto, sector y tipo.')
  }
  if (r.book === 'compras' && periodOfDate(r.documentDate) < addMonths(r.period, -LATE_MONTHS)) {
    add('El documento tiene más de tres meses de antigüedad: confirme si todavía da derecho a crédito fiscal.', false)
  }

  const rates = taxRatesAt(settingsOf(ctx), r.documentDate)
  const compare = (label: string, base: string, vat: string) => {
    const expected = new Decimal(base).times(rates.vatRate).div(100)
    if (expected.minus(vat).abs().gt(TOLERANCE)) add(`${label} ${vat} no es el ${rates.vatRate} % de ${base}.`, false)
  }
  if (r.book === 'compras' && r.documentTypeCode !== EXCLUDED_SUBJECT) {
    compare('El IVA', r.internalTaxable, r.internalVat)
    compare('El IVA de importación', new Decimal(r.importTaxable).plus(r.internmentTaxable).plus(r.importServices).toFixed(2), r.importVat)
  }
  if (r.book === 'ventas_contribuyente') compare('El IVA', r.taxable, r.vat)
  return out
}
