import { Decimal } from 'decimal.js'
import {
  EXCLUDED_SUBJECT, ZERO, addMoney, isIsoDate, moneyEquals, percentOf, subMoney, taxDocumentType, toMoney,
  type Money, type TaxAmounts, type TaxBook, type TaxEntryInput,
} from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {})
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)
const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '').replace(/^0+/, '')

const bad = (message: string) => new RuleError(message, 400, 'dte_invalid')

function money(v: unknown): Money {
  if (v === null || v === undefined || v === '') return ZERO
  try {
    const d = new Decimal(v as Decimal.Value)
    if (!d.isFinite() || d.isNegative()) throw new Error()
    return toMoney(d)
  } catch {
    throw bad('El archivo trae un monto que no es válido.')
  }
}
const first = (o: Json, ...keys: string[]): Money => money(keys.map((k) => o[k]).find((v) => v !== null && v !== undefined))

// Tax codes of the DTE catalog (CAT-015) that have their own column.
const VAT = '20'
const FOVIAL = 'D1'
const COTRANS = 'C8'

export type Company = { nit: string; nrc: string }
export type ParsedDte = { entry: Omit<TaxEntryInput, 'period' | 'partyId'>; warnings: string[] }

const isCompany = (who: Json, c: Company) =>
  (!!digits(c.nrc) && digits(str(who.nrc)) === digits(c.nrc)) || (!!digits(c.nit) && digits(str(who.nit)) === digits(c.nit))

// Received documents go to purchases and issued ones to sales; a factura de
// sujeto excluido is issued by the empresa but is a purchase.
function bookOf(type: string, issuer: Json, receiver: Json, c: Company, warnings: string[]): TaxBook {
  if (!digits(c.nit) && !digits(c.nrc)) {
    warnings.push('La ficha fiscal de la empresa no tiene NIT ni NRC: no se pudo comprobar que el documento sea suyo.')
    return 'compras'
  }
  const issued = isCompany(issuer, c)
  if (type === EXCLUDED_SUBJECT) {
    if (!issued) throw bad('La factura de sujeto excluido no fue emitida por esta empresa.')
    return 'compras'
  }
  if (issued) return type === '01' || type === '11' ? 'ventas_consumidor' : 'ventas_contribuyente'
  if (!isCompany(receiver, c)) throw bad('El documento no es de esta empresa: no aparece como emisor ni como receptor.')
  return 'compras'
}

// Reads the JSON of a DTE as Hacienda defines it, wherever the file wraps it.
export function parseDte(raw: unknown, company: Company, vatRate: (date: string) => string): ParsedDte {
  const file = obj(raw)
  const doc = file.identificacion ? file : [file.dteJson, file.documento, file.dte, file.json].map(obj).find((d) => d.identificacion)
  if (!doc) throw bad('El archivo no es un documento tributario electrónico.')
  const id = obj(doc.identificacion)
  const type = str(id.tipoDte) ?? ''
  const date = str(id.fecEmi) ?? ''
  const generationCode = str(id.codigoGeneracion)
  const controlNo = str(id.numeroControl)
  if (!['01', '03', '05', '06', '11', '14'].includes(type)) {
    throw bad(`Los documentos de tipo ${taxDocumentType(type)?.name ?? (type || 'desconocido')} no van en los libros de IVA.`)
  }
  if (!isIsoDate(date) || !generationCode || !controlNo) throw bad('Al archivo le falta la fecha, el código de generación o el número de control.')

  const warnings: string[] = []
  const issuer = obj(doc.emisor)
  const receiver = obj(type === EXCLUDED_SUBJECT ? doc.sujetoExcluido : doc.receptor)
  const book = bookOf(type, issuer, receiver, company, warnings)
  if (book === 'compras' && type === '01') {
    throw bad('Una factura de consumidor final no da crédito fiscal: pida un comprobante de crédito fiscal.')
  }
  const other = book === 'compras' && type !== EXCLUDED_SUBJECT ? issuer : receiver

  const seal = [doc, file].map((o) =>
    str(o.selloRecibido) ?? str(o.sello) ?? str(obj(o.respuestaHacienda).selloRecibido) ?? str(obj(o.responseMH).selloRecibido)).find(Boolean) ?? null
  if (!seal) warnings.push('El archivo no trae el sello de recepción de Hacienda.')

  const entry: ParsedDte['entry'] = {
    book, documentDate: date, documentTypeCode: type, documentClass: '4', number: controlNo,
    partySnapshot: partyOf(other), amounts: amountsOf(book, type, obj(doc.resumen), id, vatRate(date), warnings),
    dte: { generationCode, controlNo, seal },
  }
  return { entry, warnings }
}

function partyOf(who: Json) {
  const kind = str(who.tipoDocumento)
  const number = str(who.numDocumento)
  return {
    name: str(who.nombre), nrc: str(who.nrc),
    nit: str(who.nit) ?? (kind === '36' ? number : null), dui: kind === '13' ? number : null,
  }
}

function amountsOf(book: TaxBook, type: string, sum: Json, id: Json, rate: string, warnings: string[]): TaxAmounts {
  if (type === EXCLUDED_SUBJECT) {
    return { excludedAmount: subMoney(first(sum, 'totalCompra'), first(sum, 'descu')), incomeTaxWithheld: first(sum, 'reteRenta') }
  }
  // Global discounts are not in the line totals.
  const net = (total: string, discount: string) => subMoney(first(sum, total), first(sum, discount))
  const taxable = net('totalGravada', 'descuGravada')
  const exempt = net('totalExenta', 'descuExenta')
  const nonSubject = net('totalNoSuj', 'descuNoSuj')
  if (type === '11') {
    const services = str(obj(id).tipoItemExpor) === '2'
    if (book === 'compras') return { internalExempt: taxable }
    warnings.push('Exportación: revise si es de bienes o de servicios y si el destino está en Centroamérica.')
    return services ? { exportServices: taxable } : { exportsOutside: taxable }
  }
  if (book === 'ventas_consumidor') return { taxableGross: taxable, exempt, nonSubject, vatWithheld: first(sum, 'ivaRete1', 'ivaRete') }

  const taxes = (Array.isArray(sum.tributos) ? sum.tributos : []).map(obj)
  const tax = (pick: (code: string) => boolean) => addMoney(ZERO, ...taxes.filter((t) => pick(str(t.codigo) ?? '')).map((t) => money(t.valor)))
  const vat = tax((c) => c === VAT)
  const expected = percentOf(taxable, rate)
  if (!moneyEquals(vat, expected)) warnings.push(`El IVA del documento es ${vat}; el ${rate} % de ${taxable} es ${expected}. Se respeta el del documento.`)
  const perceived = first(sum, 'ivaPerci1', 'ivaPerci')
  const withheld = first(sum, 'ivaRete1', 'ivaRete')
  if (book === 'ventas_contribuyente') return { taxable, exempt, nonSubject, vat, vatPerceived: perceived, vatWithheld: withheld }
  return {
    internalTaxable: taxable, internalExempt: addMoney(exempt, nonSubject), internalVat: vat, vatPerceived: perceived, vatWithheld: withheld,
    fovial: tax((c) => c === FOVIAL), cotrans: tax((c) => c === COTRANS), otherTaxes: tax((c) => ![VAT, FOVIAL, COTRANS].includes(c)),
    incomeTaxWithheld: first(sum, 'reteRenta'),
  }
}
