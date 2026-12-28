import { and, asc, desc, eq, isNotNull, or } from 'drizzle-orm'
import { compareMoney } from '@accounting/shared'
import { periodsOf, providerContext, type Payables, type ServiceContext } from '@accounting/shared/server'
import { apDocuments as d, apDocumentTypes as t, apPaymentApplications as pa, apPayments as p } from '../schema.js'
import { balancesAt } from './balances.js'
import { fail } from './common.js'
import { markVoided, recordPayment } from './payments.js'

// Implementation of the `payables` contract. It never opens a transaction (the
// consumer's context is on its own) and never posts: banking puts the returned
// debits in its own entry.
export function payablesProvider(s: ServiceContext): Payables {
  const ctx = providerContext('accounts-payable', s)
  const live = (bankDocumentId: string) => ctx.db.select().from(p)
    .where(and(eq(p.empresaId, ctx.empresaId), eq(p.bankDocumentId, bankDocumentId), eq(p.status, 'open'))).get()
  return {
    applyPayment(req) {
      if (live(req.bankDocumentId)) throw fail('El documento bancario ya tiene un pago aplicado.', 409, 'already_applied')
      return recordPayment(ctx, { ...req, source: 'bank' }).debits
    },
    reversePayment(bankDocumentId, reversedOn) {
      const row = live(bankDocumentId)
      if (!row) return
      periodsOf(ctx).assertOpen(reversedOn ?? row.date, ['ap'])
      markVoided(ctx, row.id, 'Anulado o modificado en Bancos', reversedOn)
    },
    openDocuments(partyId) {
      const rows = ctx.db.select({ doc: d, typeCode: t.code }).from(d).innerJoin(t, eq(t.id, d.typeId))
        .where(and(eq(d.empresaId, ctx.empresaId), eq(d.partyId, partyId), eq(d.status, 'open'), eq(d.isNote, false)))
        .orderBy(asc(d.dueDate), asc(d.number)).all()
      const balances = balancesAt(ctx, rows.map((r) => r.doc))
      return rows.map(({ doc: x, typeCode }) => ({
        id: x.id, typeCode, number: x.number, issueDate: x.issueDate, dueDate: x.dueDate, total: x.total, balance: balances.get(x.id)!.balance,
      })).filter((x) => compareMoney(x.balance, 0) > 0)
    },
    paymentsOf(bankDocumentId) {
      const row = ctx.db.select().from(p)
        .where(and(eq(p.empresaId, ctx.empresaId), eq(p.bankDocumentId, bankDocumentId), or(eq(p.status, 'open'), isNotNull(p.reversedOn))))
        .orderBy(desc(p.createdAt)).get()
      if (!row) return []
      return ctx.db.select({ documentId: pa.documentId, typeCode: t.code, number: d.number, amount: pa.amount })
        .from(pa).innerJoin(d, eq(d.id, pa.documentId)).innerJoin(t, eq(t.id, d.typeId)).where(eq(pa.paymentId, row.id)).all()
    },
  }
}
