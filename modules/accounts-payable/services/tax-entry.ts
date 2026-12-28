import { addMoney, DTE_CLASS, EXCLUDED_SUBJECT, isZeroMoney, taxEntryRequest, type TaxAmounts } from '@accounting/shared'
import type { Ctx } from '@accounting/shared/server'
import { docRow, supplierRow, taxBooksOf } from './common.js'
import { documentTypes } from './catalogs.js'

const refOf = (id: string) => ({ sourceModule: 'cxp' as const, sourceRef: id, book: 'compras' as const })

// Writes the document in the purchases book of IVA, when that module is on and
// the type has a code of the Ministry of Finance (contratos.md §5).
export function registerTax(ctx: Ctx, documentId: string): void {
  const books = taxBooksOf(ctx)
  if (!books) return
  const doc = docRow(ctx, documentId)
  const code = documentTypes.get(ctx, doc.typeId).dteType
  if (!code || doc.isOpening) {
    if (books.find(refOf(doc.id))) books.void(refOf(doc.id), 'El comprobante ya no va al libro de compras', 'error')
    return
  }
  const amounts: TaxAmounts = code === EXCLUDED_SUBJECT
    ? { excludedAmount: addMoney(doc.taxable, doc.exempt, doc.otherCharge), excludedVat: doc.vatWithheld, incomeTaxWithheld: doc.incomeTax }
    : {
        internalTaxable: doc.taxable, internalExempt: doc.exempt, internalVat: doc.vat, vatPerceived: doc.vatPerceived,
        vatWithheld: doc.vatWithheld, otherTaxes: doc.otherCharge, incomeTaxWithheld: doc.incomeTax,
      }
  const supplier = supplierRow(ctx, doc.partyId)
  const isDte = !!doc.generationCode && !!doc.controlNo
  books.register(taxEntryRequest.parse({
    ...refOf(doc.id), documentDate: doc.issueDate, period: doc.taxPeriod ?? undefined, documentTypeCode: code,
    documentClass: isDte ? DTE_CLASS : '1', number: doc.number, partyId: doc.partyId,
    partySnapshot: { name: supplier.name, nrc: supplier.nrc, nit: supplier.nit, dui: supplier.dui },
    amounts: Object.fromEntries(Object.entries(amounts).filter(([, v]) => !isZeroMoney(v!))),
    dte: isDte ? { generationCode: doc.generationCode!, controlNo: doc.controlNo!, seal: doc.seal } : null,
    withholding: doc.withholdingNo ? { number: doc.withholdingNo } : null,
  }))
}

export function voidTax(ctx: Ctx, documentId: string, reason: string): void {
  const books = taxBooksOf(ctx)
  if (books?.find(refOf(documentId))) books.void(refOf(documentId), reason)
}
