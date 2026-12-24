import type { CustomerTerms, DteReceptor, PartyFiscal, SaleCustomer, SaleType, SaleValues } from '@accounting/shared'
import { fail, partiesOf, receivablesOf, type Ctx } from '../lib/context.js'

export type Buyer = {
  party: PartyFiscal | null
  snapshot: SaleCustomer
  receptor: DteReceptor | null
  terms: CustomerTerms | null
}

const ANONYMOUS = 'Consumidor final'
const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')

function document(p: Pick<SaleCustomer, 'nit' | 'dui'> & { passport?: string | null; other?: string | null }) {
  // A DUI also serves as NIT (homologated); a company only has NIT.
  if (p.nit) return digits(p.nit).length === 9 ? { docType: '13', docNumber: p.nit } : { docType: '36', docNumber: p.nit }
  if (p.dui) return { docType: '13', docNumber: p.dui }
  if (p.passport) return { docType: '03', docNumber: p.passport }
  return p.other ? { docType: '37', docNumber: p.other } : { docType: null, docNumber: null }
}

function registered(ctx: Ctx, type: SaleType, partyId: string): Buyer {
  const party = partiesOf(ctx).fiscal(ctx.db, partyId)
  if (!party || !party.isCustomer) throw fail('El cliente no existe.', 'party_invalid', 400)
  if (!party.isActive) throw fail(`El cliente ${party.name} está inactivo.`, 'party_inactive')
  if (type === 'C') {
    if (!party.nrc) throw fail('Para un crédito fiscal el cliente debe tener NRC. Complételo en su ficha o emita una factura.', 'nrc_required')
    if (party.isForeign) throw fail('A un cliente extranjero se le emite factura de exportación.', 'party_foreign')
  }
  if (type === 'E' && !party.isForeign) throw fail('La factura de exportación es para clientes extranjeros. Márquelo en su ficha.', 'party_not_foreign')
  return { ...buyerOf(party), terms: receivablesOf(ctx)?.terms(partyId) ?? null }
}

export function buyerOf(party: PartyFiscal): Omit<Buyer, 'terms'> {
  const { departmentCode: d, municipalityCode: m, districtCode: s, address: line } = party
  return {
    party,
    snapshot: {
      name: party.name, nrc: party.nrc, nit: party.nit, dui: party.dui, address: line, email: party.email, phone: party.phone,
      otherDocument: party.passport ?? party.foreignId,
    },
    receptor: {
      name: party.name, tradeName: party.tradeName, ...document({ ...party, other: party.foreignId }), nrc: party.nrc,
      activityCode: party.economicActivityCode, phone: party.phone, email: party.email, countryCode: party.countryCode,
      isCompany: party.kind === 'company',
      // Abroad only the text matters; here the four parts are required together.
      address: party.isForeign ? { department: '00', municipality: '00', district: '00', line: line ?? '' }
        : d && m && s && line ? { department: d, municipality: m, district: s, line } : null,
    },
  }
}

export function resolveBuyer(ctx: Ctx, type: SaleType, v: SaleValues): Buyer {
  if (v.partyId) return registered(ctx, type, v.partyId)
  if (type !== 'F') throw fail('Elija el cliente.', 'party_required', 400)
  const n = digits(v.customerDocument).length
  const snapshot: SaleCustomer = {
    name: v.customerName ?? ANONYMOUS, nrc: null, nit: n === 14 ? v.customerDocument : null, dui: n === 9 ? v.customerDocument : null,
    address: null, email: null, phone: null, otherDocument: n === 14 || n === 9 ? null : v.customerDocument,
  }
  return { party: null, ...anonymousBuyer(snapshot), terms: null }
}

// Consumidor final without a card: only what was typed on the document.
export function anonymousBuyer(snapshot: SaleCustomer): Pick<Buyer, 'snapshot' | 'receptor'> {
  const known = snapshot.name !== ANONYMOUS
  return { snapshot, receptor: known ? { name: snapshot.name, ...document({ ...snapshot, other: snapshot.otherDocument }) } : null }
}
