import { lastDayOfPeriod, periodFromSalfec, purchaseTotal, toMoney } from '@accounting/shared'
import { int, str, type Row } from '../contac/source.js'
import { dec } from '../inventory/source.js'
import { add, note } from '../inventory/types.js'
import { amount, insert, iso, numberKey, stamps, uniqueNumbers, upper, type BankCtx } from './context.js'
import { importCostLines, provisionKey, readProvisionLines, type Amounts, type Votes } from './cost-lines.js'
import type { DocumentType } from './payables-catalogs.js'

export type ApDocument = {
  id: string; key: string; label: string; partyId: string; supplier: string; received: string; due: string; voided: boolean; isNote: boolean
  // Legacy balance, to compare. Null for notes.
  balance: string | null
  quedan: string
  // Where its entry is, when the legacy says it was posted. '' = posted, but not where.
  entry: { salfec: string; type: string; number: string } | null
  provisionTotal: string
}

function amountsOf(ctx: BankCtx, r: Row, label: string): Amounts {
  const a = {
    taxable: amount(r, 'afecta'), exempt: amount(r, 'exenta'), vat: amount(r, 'iva'), vatWithheld: amount(r, 'ivare'),
    vatPerceived: amount(r, 'ivaper'), incomeTax: amount(r, 'renta'), otherCharge: amount(r, 'otrocar'), total: amount(r, 'total'),
  }
  if (purchaseTotal(a) !== a.total) note(ctx.report, 'total_no_cuadra', `${label}: ${a.total} / ${purchaseTotal(a)}`)
  return a
}

function dateOf(r: Row): string | null {
  const salfec = str(r['salfec'])
  return iso(r['fecha']) ?? iso(r['recibido']) ?? (/^\d{4}(0[1-9]|1[0-2])$/.test(salfec) ? lastDayOfPeriod(periodFromSalfec(salfec)) : null)
}

// QUEDAN and NCREDEB → ap_documents. Balances are never read, only compared.
export function importApDocuments(
  ctx: BankCtx, typeOf: (code: string) => DocumentType, payableOf: Map<string, string>, votes: Votes,
): Map<string, ApDocument> {
  const { report } = ctx
  const out = new Map<string, ApDocument>()
  const lines = readProvisionLines(ctx)
  const numbers = uniqueNumbers((n, reason) => note(report, reason === 'vacio' ? 'comprobante_sin_numero' : 'comprobante_repetido', n))

  const write = (r: Row, isNote: boolean, appliesTo: ApDocument | undefined): void => {
    const supplier = upper(r['provedor'])
    const rawKey = provisionKey(supplier, r['tipcomp'], r['comprob'], isNote)
    const label = rawKey.replace(/\|/g, ' ')
    const partyId = ctx.suppliers.get(supplier)
    const issued = dateOf(r)
    if (!partyId || !issued) {
      note(report, partyId ? 'comprobante_sin_fecha' : 'comprobante_sin_proveedor', label)
      return
    }
    const type = typeOf(upper(r['tipcomp']))
    // The debt of a purchase always grows; a note says it itself.
    const increase = isNote ? int(r['operacion']) === 1 : true
    if (!isNote && type.effect === 'decrease') note(report, 'compra_con_tipo_de_nota', label)
    const voided = r['anulado'] === true
    const amounts = amountsOf(ctx, r, label)
    const received = iso(r['recibido']) ?? issued
    const due = iso(r['vence']) ?? received
    const number = voided ? str(r['comprob']) || 'S/N' : numbers(`${partyId}|${type.id}`, str(r['comprob']))
    let key = rawKey
    for (let n = 2; out.has(key); n++) key = `${rawKey}/${n}`
    const own = key === rawKey ? lines.get(rawKey) ?? [] : []
    const id = insert(ctx, 'ap_documents', {
      empresa_id: ctx.empresaId, party_id: partyId, type_id: type.id, effect: increase ? 'increase' : 'decrease', is_note: isNote,
      number, number_key: numberKey(number), applies_to_id: appliesTo?.id ?? null, issue_date: issued, received_date: received, due_date: due,
      taxable: amounts.taxable, exempt: amounts.exempt, vat: amounts.vat, vat_withheld: amounts.vatWithheld,
      vat_perceived: amounts.vatPerceived, income_tax: amounts.incomeTax, other_charge: amounts.otherCharge, total: amounts.total,
      order_no: str(r['orden']).slice(0, 20) || null, withholding_no: str(r['nretencion']).slice(0, 20) || null,
      notes: str(r['obser']).slice(0, 250) || null, is_opening: false, status: voided ? 'voided' : 'open',
      void_reason: voided ? 'Anulado en el sistema anterior' : null, legacy_key: key, created_by: ctx.userId, ...stamps(ctx),
    })
    add(report, isNote ? 'notas_proveedor' : 'ap_documents')
    const inProvision = own.length ? importCostLines(ctx, { id, label, increase, amounts }, own, votes) : null
    const payable = inProvision ?? payableOf.get(supplier) ?? null
    if (payable) ctx.db.prepare('UPDATE ap_documents SET payable_account_id = ? WHERE id = ?').run(payable, id)
    const doc: ApDocument = {
      id, key, label, partyId, supplier, received, due, voided, isNote, balance: isNote ? null : amount(r, 'saldo'), quedan: str(r['quedan']),
      entry: r['provisiona'] === true ? { salfec: str(r['salfec']), type: upper(r['tipopar']), number: str(r['numdoc']) } : null,
      provisionTotal: toMoney(own.reduce((n, l) => (l.amount.isPos() ? n.plus(l.amount) : n), dec(0))),
    }
    out.set(key, doc)
    lines.delete(rawKey)
  }

  for (const r of ctx.src.rows('QUEDAN')) write(r, false, undefined)
  for (const r of ctx.src.rows('NCREDEB')) {
    const target = out.get(provisionKey(r['provedor'], r['tipcomp2'], r['comprob2'], false))
    if (!target) note(report, 'nota_sin_documento', provisionKey(r['provedor'], r['tipcomp'], r['comprob'], false).replace(/\|/g, ' '))
    write(r, true, target)
  }
  for (const key of lines.keys()) note(report, 'provision_sin_documento', key.replace(/\|/g, ' '))
  return out
}

// QUEDAN.QUEDAN → ap_quedans: the receipt that groups documents of a supplier.
export function importQuedans(ctx: BankCtx, docs: Iterable<ApDocument>): void {
  const groups = new Map<string, ApDocument[]>()
  for (const d of docs) {
    if (!d.quedan || d.voided || d.isNote) continue
    const key = `${d.supplier}|${d.quedan}`
    groups.set(key, [...(groups.get(key) ?? []), d])
  }
  const numbers = uniqueNumbers((n) => note(ctx.report, 'quedan_repetido', n))
  let last = 0
  for (const [key, own] of groups) {
    const first = own[0]!
    if (/^\d{1,9}$/.test(first.quedan)) last = Math.max(last, Number(first.quedan))
    const id = insert(ctx, 'ap_quedans', {
      empresa_id: ctx.empresaId, number: numbers('all', first.quedan), party_id: first.partyId,
      date: own.map((d) => d.received).sort()[0], pay_on: own.map((d) => d.due).sort().at(-1),
      status: 'open', legacy_key: key, created_by: ctx.userId, ...stamps(ctx),
    })
    for (const d of own) insert(ctx, 'ap_quedan_documents', { quedan_id: id, document_id: d.id })
    add(ctx.report, 'ap_quedans')
  }
  if (!last) return
  // The next quedan continues the legacy numbers.
  const row = ctx.db.prepare("SELECT id, next_value FROM core_sequences WHERE empresa_id = ? AND scope = 'ap_quedan' AND key = 'all'")
    .get(ctx.empresaId) as { id: string; next_value: number } | undefined
  if (!row) insert(ctx, 'core_sequences', { empresa_id: ctx.empresaId, scope: 'ap_quedan', key: 'all', next_value: last + 1, width: 6, prefix: '', updated_at: ctx.now })
  else if (row.next_value <= last) ctx.db.prepare('UPDATE core_sequences SET next_value = ?, updated_at = ? WHERE id = ?').run(last + 1, ctx.now, row.id)
}
