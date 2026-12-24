import {
  SALE_MH_CODES, addMoney, type DteIssued, type DteIssueRequest, type DteLine, type DteReceptor, type SaleCondition, type SaleTotals, type SaleType, type SaleValues,
} from '@accounting/shared'
import { dteOf, fail, SOURCE, type Ctx } from '../lib/context.js'
import type { CalcLine } from './calc.js'

type Line = Pick<CalcLine, 'isService' | 'code' | 'description' | 'unitCode' | 'quantity' | 'unitPrice' | 'discount' | 'amount' | 'vat' | 'tax'>

export type ElectronicSale = {
  id: string; type: SaleType; date: string; time: string; establishmentId: string | null; receptor: DteReceptor | null
  lines: Line[]; totals: SaleTotals; condition: SaleCondition; creditDays: number; paymentCode: string; paymentRef: string | null
  notes: string | null; originalId: string | null; export: SaleValues['export']
}

const toLine = (l: Line): DteLine => ({
  itemType: l.isService ? 2 : 1, code: l.code, description: l.description, unitCode: l.unitCode, quantity: l.quantity, unitPrice: l.unitPrice,
  discount: l.discount, nonSubject: l.tax === 'no_sujeto' ? l.amount : '0.00', exempt: l.tax === 'exento' ? l.amount : '0.00',
  taxable: l.tax === 'gravado' ? l.amount : '0.00', vat: l.vat,
})

// Inside the sale's transaction: a document that Hacienda's format rejects is not
// saved. Null when the empresa does not use electronic invoicing.
export function issueDte(ctx: Ctx, s: ElectronicSale): DteIssued | null {
  return dteOf(ctx)?.issue(dteRequest(s)) ?? null
}

export function dteRequest(s: ElectronicSale): DteIssueRequest {
  if (!s.establishmentId) throw fail('La serie no tiene establecimiento. Elíjalo en Facturación › Series.', 'establishment_missing')
  const { totals: t } = s
  return {
    source: SOURCE, sourceRef: s.id, type: SALE_MH_CODES[s.type], establishmentId: s.establishmentId, date: s.date, time: s.time,
    receptor: s.receptor, lines: s.lines.map(toLine),
    summary: {
      nonSubject: t.nonSubject, exempt: t.exempt, taxable: s.type === 'F' ? addMoney(t.taxable, t.vat) : t.taxable, discount: t.discount, vat: t.vat,
      vatWithheld: t.vatWithheld, vatPerceived: t.vatPerceived, freight: t.freight, insurance: t.insurance, total: t.total,
      condition: s.condition, notes: s.notes,
      payment: { code: s.condition === 'credito' ? '99' : s.paymentCode, reference: s.paymentRef, days: s.condition === 'credito' ? s.creditDays : null },
    },
    related: s.originalId ? { source: SOURCE, sourceRef: s.originalId } : null,
    export: s.export && {
      itemKind: Number(s.export.itemKind) as 1 | 2 | 3, customsOffice: s.export.customsOffice, regimeType: s.export.regimeType,
      regime: s.export.regime, incoterm: s.export.incoterm,
    },
  }
}
