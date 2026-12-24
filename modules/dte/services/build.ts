import { addMoney, moneyEquals, subMoney, type DteIssueRequest, type DteType } from '@accounting/shared'
import { mhName, RuleError } from '@accounting/shared/server'
import { checkSchema, type SchemaIssue } from '../lib/schema-check.js'
import {
  bodyLines, identification, issuer, letters, num, orNull, payments, receptor, type Identity, type Issuer,
} from './build-parts.js'
import factura from '../schemas/fe-f-v2.json' with { type: 'json' }
import ccf from '../schemas/fe-ccf-v4.json' with { type: 'json' }
import nc from '../schemas/fe-nc-v4.json' with { type: 'json' }
import nd from '../schemas/fe-nd-v4.json' with { type: 'json' }
import fex from '../schemas/fe-fex-v3.json' with { type: 'json' }

const SCHEMAS: Record<DteType, Record<string, unknown>> = { '01': factura, '03': ccf, '05': nc, '06': nd, '11': fex }

export type Related = { type: DteType; generationCode: string; date: string }

function summary(req: DteIssueRequest) {
  const s = req.summary
  const { type } = req
  const subTotal = addMoney(s.nonSubject, s.exempt, s.taxable)
  const vat20 = num(s.taxable) > 0 ? [{ codigo: '20', descripcion: 'Impuesto al Valor Agregado 13%', valor: num(s.vat) }] : null
  const tail = { totalNoGravado: 0, totalPagar: num(s.total), totalLetras: letters(s.total), condicionOperacion: s.condition === 'credito' ? 2 : 1 }
  const notes = { observaciones: orNull(s.notes) }
  if (type === '11') {
    const e = req.export
    return {
      totalGravada: num(s.taxable), descuGravada: 0, porcentajeDescuento: 0, totalDescu: num(s.discount),
      seguro: num(s.insurance), flete: num(s.freight),
      tributos: null, montoTotalOperacion: num(addMoney(s.taxable, s.freight ?? '0', s.insurance ?? '0')), totalNoOnerosas: 0, ...tail,
      saldoFavor: 0, pagos: payments(req), codIncoterms: e?.incoterm ?? null, descIncoterms: mhName('incoterms', e?.incoterm),
      numPagoElectronico: null, ...notes,
    }
  }
  const sales = { totalNoSuj: num(s.nonSubject), totalExenta: num(s.exempt), totalGravada: num(s.taxable), subTotalVentas: num(subTotal) }
  if (type === '05' || type === '06') {
    return {
      ...sales, totalDescu: num(s.discount), tributos: vat20, montoTotalOperacion: num(addMoney(subTotal, s.vat)),
      ivaPerci: num(s.vatPerceived), totalIva: 0, ivaRete: num(s.vatWithheld), ...tail, codigoRetencionMH: null, ...notes,
      ...(type === '06' ? { numPagoElectronico: null } : {}),
    }
  }
  const common = {
    ...sales, descuNoSuj: 0, descuExenta: 0, descuGravada: 0, porcentajeDescuento: 0, totalDescu: num(s.discount), subTotal: num(subTotal),
    ivaRete: num(s.vatWithheld), ...tail, saldoFavor: 0, pagos: payments(req), numPagoElectronico: null, ...notes,
  }
  return type === '01'
    ? { ...common, tributos: null, montoTotalOperacion: num(subTotal), totalIva: num(s.vat) }
    : { ...common, tributos: vat20, ivaPerci: num(s.vatPerceived), montoTotalOperacion: num(addMoney(subTotal, s.vat)) }
}

// The amounts must agree to the cent before anything is saved or sent.
function checkTotals(req: DteIssueRequest): void {
  const s = req.summary
  const bad = (what: string) => new RuleError(`El documento no cuadra: ${what}. No se grabó nada.`, 409, 'dte_totals')
  for (const [k, label] of [['nonSubject', 'ventas no sujetas'], ['exempt', 'ventas exentas'], ['taxable', 'ventas gravadas'], ['discount', 'descuentos']] as const) {
    if (!moneyEquals(addMoney(...req.lines.map((l) => l[k])), s[k])) throw bad(`la suma de ${label} no es la del resumen`)
  }
  const vat = req.type === '01' ? '0' : s.vat
  const total = subMoney(addMoney(s.nonSubject, s.exempt, s.taxable, vat, s.vatPerceived, s.freight ?? '0', s.insurance ?? '0'), s.vatWithheld)
  if (!moneyEquals(total, s.total)) throw bad(`el total es ${s.total} y la suma da ${total}`)
}

const FIELD_NAMES: Record<string, string> = {
  nit: 'NIT', nrc: 'NRC', nombre: 'nombre', codActividad: 'código de actividad económica', descActividad: 'actividad económica',
  departamento: 'departamento', municipio: 'municipio', distrito: 'distrito', complemento: 'dirección', direccion: 'dirección completa',
  telefono: 'teléfono', correo: 'correo', numDocumento: 'número de documento', tipoDocumento: 'tipo de documento', codPais: 'país', nombrePais: 'país',
}

// Turns a schema path into what the user has to fix, and where.
function explain(i: SchemaIssue): string {
  const field = i.path.split('.').pop()!
  const name = FIELD_NAMES[field] ?? field
  if (i.path.startsWith('emisor')) return `Ficha fiscal de la empresa: ${name} ${i.message}`
  if (i.path.startsWith('receptor')) return `Cliente: ${name} ${i.message}`
  return `${i.path} ${i.message}`
}

export function assertSchema(doc: unknown, schema: Record<string, unknown>): void {
  const issues = checkSchema(doc, schema)
  if (!issues.length) return
  const text = [...new Set(issues.map(explain))]
  throw new RuleError(
    `Faltan datos para el documento electrónico. ${text.slice(0, 5).join('. ')}${text.length > 5 ? ` (y ${text.length - 5} más)` : ''}.`, 409, 'dte_invalid',
  )
}

// Pure: the JSON Hacienda receives, checked against its schema and totals.
export function buildDte(req: DteIssueRequest, id: Identity, from: Issuer, related: Related | null): Record<string, unknown> {
  checkTotals(req)
  const { type } = req
  const note = type === '05' || type === '06'
  const e = req.export
  const doc: Record<string, unknown> = {
    identificacion: identification(type, id, req.date, req.time),
    documentoRelacionado: related && [{ tipoDocumento: related.type, tipoGeneracion: 2, numeroDocumento: related.generationCode, fechaEmision: related.date }],
    emisor: {
      ...issuer(type, from),
      ...(type === '11' ? { tipoItemExpor: e?.itemKind ?? 1, recintoFiscal: e?.customsOffice ?? null, tipoRegimen: e?.regimeType ?? null, regimen: e?.regime ?? null } : {}),
    },
    receptor: receptor(type, req.receptor),
    ventaTercero: null,
    ...(note ? {} : { otrosDocumentos: null }),
    ...(type === '11' ? { compraTercero: null } : {}),
    cuerpoDocumento: bodyLines(req, related?.generationCode ?? null),
    resumen: summary(req),
    apendice: null,
  }
  assertSchema(doc, SCHEMAS[type])
  return doc
}
