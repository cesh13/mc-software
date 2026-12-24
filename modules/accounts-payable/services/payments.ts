import { eq } from 'drizzle-orm'
import { compareMoney, addMoney, toMoney, ZERO, type manualPaymentInput, type Money } from '@accounting/shared'
import { assertAccount, auditIn, inTx, newId, notFound, nowIso, periodsOf, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { apDocuments as d, apPaymentApplications as pa, apPayments as p } from '../schema.js'
import { balanceOf } from './balances.js'
import { docRow, fail, ledgerOf, requirePayableAccount, reversalDate, setting, SOURCE, supplierRow } from './common.js'

type NewPayment = {
  partyId: string; date: string; reference: string; source: 'bank' | 'manual'
  bankDocumentId?: string | null; counterAccountId?: string | null; reason?: string | null
  applications: { documentId: string; amount: string }[]
}
type Debit = { accountId: string; amount: Money }

// Records a payment and returns what it debits, by payable account.
export function recordPayment(ctx: Ctx, input: NewPayment): { id: string; debits: Debit[] } {
  const supplier = supplierRow(ctx, input.partyId)
  periodsOf(ctx).assertOpen(input.date, ['ap'])
  const id = newId()
  const now = nowIso()
  ctx.db.insert(p).values({
    id, empresaId: ctx.empresaId, partyId: input.partyId, date: input.date, reference: input.reference, source: input.source,
    bankDocumentId: input.bankDocumentId ?? null, counterAccountId: input.counterAccountId ?? null, reason: input.reason ?? null,
    status: 'open', createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  const debits = new Map<string, Money>()
  const seen = new Set<string>()
  for (const a of input.applications) {
    const doc = docRow(ctx, a.documentId)
    if (seen.has(doc.id)) throw fail(`El comprobante ${doc.number} está repetido en el pago.`, 400, 'document_repeated')
    seen.add(doc.id)
    if (doc.partyId !== input.partyId) throw fail(`El comprobante ${doc.number} no es de ${supplier.name}.`, 409, 'other_supplier')
    if (doc.status !== 'open' || doc.isNote) throw fail(`El comprobante ${doc.number} no se puede pagar.`, 409, 'document_not_payable')
    if (input.date < doc.receivedDate) throw fail(`El pago es anterior a la recepción del comprobante ${doc.number}.`, 409, 'payment_before_document')
    const { balance } = balanceOf(ctx, doc)
    if (compareMoney(a.amount, balance) > 0) {
      throw fail(`El abono al comprobante ${doc.number} (${a.amount}) es mayor que su saldo (${balance}).`, 409, 'exceeds_balance')
    }
    const accountId = requirePayableAccount(ctx, doc)
    if (!doc.payableAccountId) ctx.db.update(d).set({ payableAccountId: accountId }).where(eq(d.id, doc.id)).run()
    debits.set(accountId, addMoney(debits.get(accountId) ?? 0, a.amount))
    ctx.db.insert(pa).values({ id: newId(), paymentId: id, documentId: doc.id, amount: toMoney(a.amount) }).run()
  }
  auditIn(ctx, 'crear', 'abono_proveedor', id, { ...input })
  return { id, debits: [...debits].map(([accountId, amount]) => ({ accountId, amount })) }
}

export function markVoided(ctx: Ctx, id: string, reason: string, reversedOn: string | null): void {
  const now = nowIso()
  ctx.db.update(p).set({ status: 'voided', voidReason: reason, voidedAt: now, voidedBy: ctx.userId, reversedOn, updatedAt: now })
    .where(eq(p.id, id)).run()
  auditIn(ctx, 'anular', 'abono_proveedor', id, { reason, reversedOn })
}

// A payment without a bank document: a compensation, or one made elsewhere.
export function createManualPayment(ctx: Ctx, input: z.output<typeof manualPaymentInput>): string {
  return inTx(ctx, (tx) => {
    const { id, debits } = recordPayment(tx, { ...input, source: 'manual' })
    if (input.counterAccountId) {
      assertAccount(tx, input.counterAccountId, 'cuenta de contrapartida')
      periodsOf(tx).assertOpen(input.date, ['gl'])
      const entryTypeId = setting<string | null>(tx, 'entryTypeId')
      if (!entryTypeId) throw fail('Falta elegir el tipo de partida (Cuentas por pagar › Configuración).', 409, 'entry_type_missing')
      const detail = `${input.reference} ${supplierRow(tx, input.partyId).name}`.slice(0, 200)
      const total = addMoney(...debits.map((x) => x.amount))
      const entry = ledgerOf(tx).post({
        source: SOURCE, sourceRef: id, entryTypeId, date: input.date, concept: `Abono ${detail}`.slice(0, 120),
        lines: [
          ...debits.map((x) => ({ accountId: x.accountId, detail, debit: x.amount, credit: ZERO })),
          { accountId: input.counterAccountId, detail, debit: ZERO, credit: total },
        ],
      })
      tx.db.update(p).set({ glEntryId: entry.entryId }).where(eq(p.id, id)).run()
    }
    return id
  })
}

export function voidManualPayment(ctx: Ctx, id: string, reason: string, date?: string | null): void {
  inTx(ctx, (tx) => {
    const row = tx.db.select().from(p).where(eq(p.id, id)).get()
    if (!row || row.empresaId !== tx.empresaId) throw notFound('El abono')
    if (row.status !== 'open') throw fail('El abono ya está anulado.', 409, 'payment_voided')
    if (row.source === 'bank') throw fail('Este abono viene de Bancos: anule allí el cheque o la transferencia.', 409, 'payment_from_bank')
    const reversedOn = reversalDate(tx, { date: row.date, glDate: row.glEntryId ? row.date : null }, date)
    if (row.glEntryId) ledgerOf(tx).void({ source: SOURCE, sourceRef: id }, { date: reversedOn ?? row.date, reason })
    markVoided(tx, id, reason, reversedOn)
  })
}
