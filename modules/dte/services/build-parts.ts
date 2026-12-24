import { Decimal } from 'decimal.js'
import {
  subMoney, toMoney, type DteAddress, type DteIssueRequest, type DteReceptor, type DteType, type EmpresaProfile, type Money,
} from '@accounting/shared'
import { mhName } from '@accounting/shared/server'
import { amountInWords } from '../lib/words.js'

export const VERSIONS: Record<DteType, number> = { '01': 2, '03': 4, '05': 4, '06': 4, '11': 3 }

export type Identity = {
  // Hacienda's code: 00 tests, 01 production. The simulator uses 00.
  ambiente: '00' | '01'
  controlNo: string
  generationCode: string
  contingency: { type: number; reason: string | null } | null
}
export type Issuer = { profile: EmpresaProfile; code: string; pos: string; phone: string | null; address: string | null }

export const num = (v: string | undefined): number => Number(v ?? '0')
export const digits = (v: string | null | undefined): string => (v ?? '').replace(/\D/g, '')
export const orNull = (v: string | null | undefined): string | null => v?.trim() || null
const pad = (v: string | null | undefined) => (v ? v.padStart(2, '0') : '')

export function identification(type: DteType, id: Identity, date: string, time: string) {
  return {
    version: VERSIONS[type], ambiente: id.ambiente, tipoDte: type, numeroControl: id.controlNo, codigoGeneracion: id.generationCode,
    tipoModelo: id.contingency ? 2 : 1, tipoOperacion: id.contingency ? 2 : 1,
    tipoContingencia: id.contingency?.type ?? null, motivoContin: id.contingency?.reason ?? null,
    fecEmi: date, horEmi: time, tipoMoneda: 'USD',
    ...(type === '05' || type === '06' ? { fusion: null } : {}),
  }
}

export function issuer(type: DteType, i: Issuer) {
  const p = i.profile
  return {
    nit: digits(p.nit), nrc: digits(p.nrc), nombre: p.legalName.trim(), codActividad: p.economicActivityCode,
    descActividad: mhName('activities', p.economicActivityCode)?.slice(0, 150) ?? p.giro.slice(0, 150),
    nombreComercial: orNull(p.tradeName)?.slice(0, 150) ?? null,
    direccion: {
      departamento: pad(p.departmentCode), municipio: pad(p.municipalityCode), distrito: pad(p.districtCode),
      complemento: (i.address ?? p.address).slice(0, 200),
    },
    telefono: i.phone ?? p.phone, correo: p.email,
    ...(type === '05' || type === '06' ? {} : { codEstable: i.code, codPuntoVenta: i.pos }),
  }
}

const address = (a: DteAddress | null | undefined) => a && {
  departamento: pad(a.department), municipio: pad(a.municipality), distrito: pad(a.district), complemento: a.line.slice(0, 200),
}
const phone = (v: string | null | undefined) => (v && v.trim().length >= 8 ? v.trim().slice(0, 30) : null)

// CAT-022: NIT (36) travels as digits only; DUI (13) keeps its dash.
export const docNumber = (r: DteReceptor) => (r.docType === '36' ? digits(r.docNumber) : orNull(r.docNumber))

export function receptor(type: DteType, r: DteReceptor | null) {
  if (!r) return null
  const activity = mhName('activities', r.activityCode)?.slice(0, 150) ?? null
  const common = { nombre: r.name.slice(0, 250), telefono: phone(r.phone), correo: orNull(r.email) }
  const tradeName = orNull(r.tradeName)?.slice(0, 150) ?? null
  if (type === '11') {
    return {
      ...common, nombreComercial: tradeName, tipoDocumento: r.docType, numDocumento: docNumber(r),
      descActividad: activity ?? 'Actividad no especificada', codPais: r.countryCode ?? '', nombrePais: mhName('countries', r.countryCode)?.slice(0, 50) ?? '',
      complemento: r.address?.line.slice(0, 200) ?? '', tipoPersona: r.isCompany ? 2 : 1,
    }
  }
  const local = { ...common, nrc: digits(r.nrc) || null, codActividad: orNull(r.activityCode), descActividad: activity, direccion: address(r.address) ?? null }
  if (type === '03') return { ...local, nit: digits(r.docNumber), nombreComercial: tradeName }
  if (type === '01') return { ...local, tipoDocumento: r.docNumber ? r.docType : null, numDocumento: docNumber(r) }
  return { ...local, nombreComercial: tradeName, tipoDocumento: r.docType, numDocumento: docNumber(r) }
}

// Splits an amount of the summary among the taxed lines; the last one takes the cents left.
function shareByLine(req: DteIssueRequest, total: Money): Money[] {
  const last = req.lines.reduce((at, l, n) => (num(l.taxable) > 0 ? n : at), -1)
  let left = total
  return req.lines.map((l, n) => {
    if (num(l.taxable) === 0 || num(total) === 0) return '0.00'
    const part = n === last ? left : toMoney(new Decimal(total).times(l.taxable).div(req.summary.taxable))
    left = subMoney(left, part)
    return part
  })
}

export function bodyLines(req: DteIssueRequest, relatedCode: string | null) {
  const { type } = req
  const note = type === '05' || type === '06'
  const share = (total: Money, n: number) => (note ? num(shareByLine(req, total)[n]) : 0)
  return req.lines.map((l, n) => ({
    numItem: n + 1, tipoItem: l.itemType, numeroDocumento: relatedCode, codigo: orNull(l.code)?.slice(0, 25) ?? null, codTributo: null,
    descripcion: l.description.slice(0, 1500), cantidad: num(l.quantity), uniMedida: num(l.unitCode), precioUni: num(l.unitPrice),
    montoDescu: num(l.discount),
    ...(type === '11' ? {} : { ventaNoSuj: num(l.nonSubject), ventaExenta: num(l.exempt) }),
    ventaGravada: num(l.taxable),
    // C3: exports at 0 %. A factura already includes its VAT.
    tributos: type === '01' || num(l.taxable) === 0 ? null : [type === '11' ? 'C3' : '20'],
    ...(note || type === '11' ? {} : { psv: 0 }),
    noGravado: 0,
    ...(type === '01' ? { ivaItem: num(l.vat) } : {}),
    // The VAT itself goes in `tributos`; totalIva is for notes on a retention receipt (07).
    ...(note ? { ivaPerci: share(req.summary.vatPerceived, n), totalIva: 0, ivaRete: share(req.summary.vatWithheld, n) } : {}),
  }))
}

export function payments(req: DteIssueRequest) {
  const { condition, payment, total } = req.summary
  const credit = condition === 'credito'
  return [{
    codigo: payment.code, montoPago: num(total), referencia: orNull(payment.reference),
    plazo: credit ? '01' : null, periodo: credit ? payment.days || 1 : null,
  }]
}

export const letters = (total: string) => amountInWords(toMoney(total))
