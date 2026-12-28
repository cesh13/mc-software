import { Decimal } from 'decimal.js'
import { lastDayOfPeriod, periodFromSalfec, toMoney } from '@accounting/shared'
import { str, type Row } from '../contac/source.js'
import { dec } from '../inventory/source.js'
import { add, note } from '../inventory/types.js'
import { insert, iso, stamps, type BankCtx, type ImportedDocument } from './context.js'
import { provisionKey } from './cost-lines.js'
import { bankKey, type PaidByCheck } from './documents.js'
import type { ApDocument } from './payables-documents.js'

const documentKey = (r: Row) => provisionKey(r['provedor'], r['tipcomp'], r['comprob'], false)

export function paidByCheck(rows: Row[]): PaidByCheck {
  const out: PaidByCheck = new Map()
  for (const r of rows) {
    if (r['sistema'] !== true) out.set(bankKey(r), (out.get(bankKey(r)) ?? new Decimal(0)).plus(dec(r['pago'])))
  }
  return out
}

type Group = { rows: Row[]; bank: ImportedDocument | undefined; partyId: string; reason: string | null }

// MOVQUE → ap_payments, one per bank document. Without a live bank document the
// payment is kept as a manual one, which says why.
export function importPayments(ctx: BankCtx, rows: Row[], docs: Map<string, ApDocument>, bankDocs: Map<string, ImportedDocument>): void {
  const groups = new Map<string, Group>()
  const taken = new Map<string, string>()
  for (const r of rows) {
    const doc = docs.get(documentKey(r))
    const label = documentKey(r).replace(/\|/g, ' ')
    if (!doc || !dec(r['pago']).gt(0)) {
      note(ctx.report, doc ? 'abono_sin_monto' : 'abono_sin_comprobante', label)
      continue
    }
    const manual = r['sistema'] === true
    const key = bankKey(r)
    const bank = manual ? undefined : bankDocs.get(key)
    let reason: string | null = manual ? 'Cancelación manual en el sistema anterior' : null
    if (!manual && !bank) reason = 'Su cheque no se encontró en el sistema anterior'
    else if (bank?.voided) reason = 'Su cheque está anulado en el sistema anterior'
    else if (bank && (taken.get(key) ?? doc.partyId) !== doc.partyId) reason = 'El mismo cheque pagó a otro proveedor'
    if (!reason) taken.set(key, doc.partyId)
    else if (!manual) note(ctx.report, 'abono_sin_cheque', `${label}: ${reason.toLowerCase()}`)
    // Payments of different days are different manual payments.
    const id = [reason ? `M|${str(r['fechach'])}` : 'B', key, doc.partyId].join('|')
    const group = groups.get(id) ?? { rows: [], bank: reason ? undefined : bank, partyId: doc.partyId, reason }
    group.rows.push(r)
    groups.set(id, group)
  }
  for (const [key, g] of groups) {
    const first = g.rows[0]!
    const salfec = str(first['salfec'])
    const date = g.bank?.date ?? iso(first['fechach'])
      ?? (/^\d{4}(0[1-9]|1[0-2])$/.test(salfec) ? lastDayOfPeriod(periodFromSalfec(salfec)) : docs.get(documentKey(first))!.received)
    const id = insert(ctx, 'ap_payments', {
      empresa_id: ctx.empresaId, party_id: g.partyId, date, reference: str(first['numdoc']) || 'S/N', source: g.bank ? 'bank' : 'manual',
      bank_document_id: g.bank?.id ?? null, reason: g.reason, status: 'open', legacy_key: key, created_by: ctx.userId, ...stamps(ctx),
    })
    add(ctx.report, g.bank ? 'ap_payments' : 'abonos_manuales')
    const amounts = new Map<string, Decimal>()
    for (const r of g.rows) {
      const doc = docs.get(documentKey(r))!
      if (doc.voided) note(ctx.report, 'abono_a_anulado', doc.label)
      amounts.set(doc.id, (amounts.get(doc.id) ?? new Decimal(0)).plus(dec(r['pago'])))
      add(ctx.report, 'abonos_aplicados')
    }
    for (const [documentId, sum] of amounts) insert(ctx, 'ap_payment_applications', { payment_id: id, document_id: documentId, amount: toMoney(sum) })
    // The cheque of a payment is the supplier's, even if the legacy left it blank.
    if (g.bank) ctx.db.prepare('UPDATE bnk_documents SET party_id = ? WHERE id = ? AND party_id IS NULL').run(g.partyId, g.bank.id)
  }
}
