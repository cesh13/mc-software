import { Decimal } from 'decimal.js'
import { addMoney, toMoney, type TaxBook, type TaxIssue } from '@accounting/shared'
import { settingsOf, type Ctx } from '../../lib/context.js'
import { entriesOf, type EntryRow } from '../entries-read.js'
import { dmy, docOf, idPair, isSet, withholdingDoc } from './format.js'
import type { Annex } from './types.js'

type Amount = 'vatWithheld' | 'vatPerceived' | 'vatAdvance' | 'vatWithheldFull'

export const select = (ctx: Ctx, book: TaxBook, period: string, amount: Amount) =>
  entriesOf(ctx, book, period, period).filter((r) => isSet(r[amount]))

export const taxableOf = (r: EntryRow) =>
  r.book === 'compras' ? addMoney(r.internalTaxable, r.internmentTaxable, r.importTaxable, r.importServices) : r.taxable

// The comprobante de retención (07) is what Hacienda asks for, not the crédito fiscal.
export function missingVoucher(entries: EntryRow[]): TaxIssue[] {
  return entries.filter((r) => !r.withholdingNumber).map((r) => ({
    entryId: r.id, document: `${r.documentTypeCode} ${r.number}`, blocking: true,
    message: 'Falta el número del comprobante de retención.',
  }))
}

export function advanceBase(ctx: Ctx, r: EntryRow): string {
  const rate = new Decimal(settingsOf(ctx).get<string>('tax', 'advanceRate', r.documentDate))
  return rate.isZero() ? '0.00' : toMoney(new Decimal(r.vatAdvance).times(100).div(rate))
}

export const annex6: Annex = {
  id: '6', label: 'Anexo 6 · Anticipo a cuenta 2 % que le cobraron', detail: 'Casilla 161. Lo cobran, por ejemplo, los emisores de tarjetas.',
  columns: ['NIT del agente', 'Fecha', 'Serie', 'Número', 'Monto sujeto', 'Anticipo', 'DUI del agente', 'Anexo'],
  build(ctx, period) {
    const entries = select(ctx, 'compras', period, 'vatAdvance')
    return {
      entries,
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = docOf(r)
        return [id.nit, dmy(r.documentDate), d.series, d.number, advanceBase(ctx, r), r.vatAdvance, id.dui, '6']
      }),
    }
  },
}

export const annex7: Annex = {
  id: '7', label: 'Anexo 7 · Retención 1 % que le hicieron', detail: 'Casilla 162. Clientes grandes contribuyentes que retuvieron IVA.',
  columns: ['NIT del agente', 'Fecha', 'Tipo', 'Serie', 'Número', 'Monto sujeto', 'Retención', 'DUI del agente', 'Anexo'],
  build(ctx, period) {
    const entries = select(ctx, 'ventas_contribuyente', period, 'vatWithheld')
    return {
      entries, issues: missingVoucher(entries),
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = withholdingDoc(r)
        return [id.nit, d.date, '07', d.series, d.number, taxableOf(r), r.vatWithheld, id.dui, '7']
      }),
    }
  },
}

export const annex8: Annex = {
  id: '8', label: 'Anexo 8 · Percepción 1 % que le hicieron', detail: 'Casilla 163. Proveedores grandes contribuyentes que percibieron IVA.',
  columns: ['NIT del agente', 'Fecha', 'Tipo', 'Serie', 'Número', 'Monto sujeto', 'Percepción', 'DUI del agente', 'Anexo'],
  build(ctx, period) {
    const entries = select(ctx, 'compras', period, 'vatPerceived')
    return {
      entries,
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = docOf(r)
        return [id.nit, dmy(r.documentDate), r.documentTypeCode, d.series, d.number, taxableOf(r), r.vatPerceived, id.dui, '8']
      }),
    }
  },
}
