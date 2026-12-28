// Reads the JSON of a DTE received from a supplier into the fields of a purchase
// (legacy "Leer json"). Pure and tolerant: unknown fields are ignored, v1 and v2
// names are accepted (docs/legacy/dte/business-rules.md).
import { Decimal } from 'decimal.js'
import { isIsoDate } from './period.js'
import { ZERO, toMoney, type Money } from './money.js'

export type DtePurchase = {
  dteType: string
  number: string
  issueDate: string | null
  generationCode: string | null
  controlNo: string | null
  seal: string | null
  supplier: { name: string | null; nrc: string | null; nit: string | null }
  taxable: Money; exempt: Money; vat: Money; vatWithheld: Money; vatPerceived: Money; incomeTax: Money; otherCharge: Money
  total: Money
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const VAT_TRIBUTE = '20'

function amount(...values: unknown[]): Money {
  for (const v of values) {
    if ((typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()))) return toMoney(String(v))
  }
  return ZERO
}

// Returns a message in Spanish when the file is not a DTE we can use.
export function readDtePurchase(source: string): DtePurchase | { error: string } {
  let root: Obj
  try {
    root = obj(JSON.parse(source.replace(/^\uFEFF/, '')))
  } catch {
    return { error: 'El archivo no es un JSON válido.' }
  }
  // Some issuers wrap the document next to the reply of the Ministry of Finance.
  const doc = root['identificacion'] ? root : obj(root['dteJson'] ?? root['documento'] ?? root['dte'])
  const id = obj(doc['identificacion'])
  const dteType = text(id['tipoDte'])
  if (!dteType) return { error: 'El archivo no parece un documento tributario electrónico.' }
  if (!['03', '05', '06'].includes(dteType)) {
    return { error: `El documento es de tipo ${dteType}; solo se leen crédito fiscal (03), nota de crédito (05) y nota de débito (06).` }
  }
  const r = obj(doc['resumen'])
  const issuer = obj(doc['emisor'])
  const tributes = Array.isArray(r['tributos']) ? r['tributos'].map(obj) : []
  const sum = (list: Obj[]) => toMoney(list.reduce((a, t) => a.plus(amount(t['valor'])), new Decimal(0)))
  const vat = sum(tributes.filter((t) => t['codigo'] === VAT_TRIBUTE))
  const others = sum(tributes.filter((t) => t['codigo'] !== VAT_TRIBUTE))
  const controlNo = text(id['numeroControl'])
  const date = text(id['fecEmi'])
  const reply = obj(root['respuestaHacienda'] ?? root['respuestaMH'])
  // Line discounts are already out of the sales; the summary discounts are not.
  const less = (v: unknown, discount: unknown) => toMoney(new Decimal(amount(v)).minus(amount(discount)))
  return {
    dteType,
    // Same rule as the legacy screen: the last ten characters of the control number.
    number: controlNo ? controlNo.slice(-10) : '',
    issueDate: isIsoDate(date) ? date : null,
    generationCode: text(id['codigoGeneracion']), controlNo,
    seal: text(doc['selloRecibido']) ?? text(root['selloRecibido']) ?? text(reply['selloRecibido']),
    supplier: { name: text(issuer['nombre']), nrc: text(issuer['nrc']), nit: text(issuer['nit']) },
    taxable: less(r['totalGravada'], r['descuGravada']),
    exempt: toMoney(new Decimal(less(r['totalExenta'], r['descuExenta'])).plus(less(r['totalNoSuj'], r['descuNoSuj']))),
    vat,
    vatWithheld: amount(r['ivaRete1'], r['ivaRete']), vatPerceived: amount(r['ivaPerci1'], r['ivaPerci']),
    incomeTax: amount(r['reteRenta']),
    otherCharge: toMoney(new Decimal(others).plus(amount(r['totalNoGravado']))),
    total: amount(r['totalPagar'], r['montoTotalOperacion']),
  }
}
