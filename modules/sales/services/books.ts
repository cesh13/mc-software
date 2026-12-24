import {
  addMoney, isZeroMoney, SALE_MH_CODES, type DteIssued, type SaleCustomer, type SaleTotals, type SaleType, type TaxAmounts,
} from '@accounting/shared'
import { setting, SOURCE, taxBooksOf, type Ctx } from '../lib/context.js'
import type { CalcLine } from './calc.js'

// Central America has its own export column in the consumer book.
const CENTRAL_AMERICA = ['GT', 'HN', 'NI', 'CR', 'PA']

export type BookedSale = {
  id: string; type: SaleType; number: string; date: string; partyId: string | null; customer: SaleCustomer; countryCode: string | null
  totals: SaleTotals; lines: CalcLine[]; entryId: string | null; dte: DteIssued | null
}

export const bookOf = (type: SaleType) => (type === 'F' || type === 'E' ? 'ventas_consumidor' as const : 'ventas_contribuyente' as const)

function amounts(s: BookedSale): TaxAmounts {
  const { totals: t } = s
  if (s.type === 'E') {
    const services = addMoney(...s.lines.filter((l) => l.isService).map((l) => l.amount))
    const goods = addMoney(...s.lines.filter((l) => !l.isService).map((l) => l.amount), t.freight, t.insurance)
    return { exportServices: services, [CENTRAL_AMERICA.includes(s.countryCode ?? '') ? 'exportsInside' : 'exportsOutside']: goods }
  }
  if (s.type === 'F') return { exempt: t.exempt, nonSubject: t.nonSubject, taxableGross: addMoney(t.taxable, t.vat), vatWithheld: t.vatWithheld }
  return { exempt: t.exempt, nonSubject: t.nonSubject, taxable: t.taxable, vat: t.vat, vatPerceived: t.vatPerceived, vatWithheld: t.vatWithheld }
}

function classification(ctx: Ctx, s: BookedSale) {
  const taxed = !isZeroMoney(s.totals.taxable)
  const free = !isZeroMoney(addMoney(s.totals.exempt, s.totals.nonSubject))
  const service = s.lines.every((l) => l.isService)
  return {
    operationType: s.type === 'E' || (taxed && !free) ? '1' : taxed ? '4' : '2',
    incomeType: s.type === 'E' ? (service ? '9' : '7') : setting<string>(ctx, 'incomeType'),
  }
}

export function registerInBooks(ctx: Ctx, s: BookedSale): void {
  taxBooksOf(ctx)?.register({
    book: bookOf(s.type), sourceModule: SOURCE, sourceRef: s.id, glEntryId: s.entryId, documentDate: s.date,
    documentTypeCode: SALE_MH_CODES[s.type], documentClass: s.dte ? '4' : '1', number: s.number, partyId: s.partyId,
    partySnapshot: { name: s.customer.name, nrc: s.customer.nrc, nit: s.customer.nit, dui: s.customer.dui },
    amounts: amounts(s), dte: s.dte && { generationCode: s.dte.generationCode, controlNo: s.dte.controlNo }, classification: classification(ctx, s),
  })
}
