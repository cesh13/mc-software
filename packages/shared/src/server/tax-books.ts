import { TAX_NS } from '../tax-settings.js'
import type { TaxRates } from '../tax-calc.js'
import type { TaxBook, TaxSource, TaxVoidKind } from '../tax.js'
import type { TaxEntryRequest } from '../tax-requests.js'
import type { SettingsService } from './contracts.js'

export type TaxSourceRef = { sourceModule: TaxSource; sourceRef: string }

// Contract `taxBooks`, provided by tax (contratos.md §5). Bind it to a context on
// the caller's transaction: the provider never opens its own.
export interface TaxBooks {
  // Upsert by sourceModule + sourceRef + book. Throws 'period_closed' when the
  // month of the book (the current one or the new one) is closed.
  register(req: TaxEntryRequest): { taxEntryId: string }
  // Default kind 'anulado': the document existed and was invalidated.
  void(ref: TaxSourceRef & { book: TaxBook }, reason: string, kind?: TaxVoidKind): void
  // Seal received after issuing. Works on closed months: it changes no amount.
  updateDte(ref: TaxSourceRef, dte: { generationCode: string; controlNo: string; seal?: string | null }): void
  find(ref: TaxSourceRef & { book: TaxBook }): { taxEntryId: string; period: string } | null
}

// Rates in force on the date of the document, for `tax-calc`.
export function taxRatesAt(settings: SettingsService, date: string): TaxRates {
  const get = <T>(key: string) => settings.get<T>(TAX_NS, key, date)
  return {
    vatRate: get('vatRate'),
    withholdingRate: get('withholdingRate'),
    withholdingMinBase: get('withholdingMinBase'),
    perceptionRate: get('perceptionRate'),
    perceptionMinBase: get('perceptionMinBase'),
    incomeTaxRate: get('incomeTaxRate'),
    isLargeTaxpayer: get('isLargeTaxpayer'),
  }
}
