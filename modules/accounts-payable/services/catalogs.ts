import { and, asc, eq } from 'drizzle-orm'
import { addMoney, ZERO, type ApDocumentType, type Money, type Supplier, type supplierTermsInput } from '@accounting/shared'
import { accountNames, assertAccount, auditIn, catalog, inTx, newId, nowIso, RuleError, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { ptyPartiesRef as party } from '../refs.js'
import { apDocuments as d, apDocumentTypes, apSupplierTerms as t } from '../schema.js'
import { balancesAt } from './balances.js'
import { setting, supplierRow, termsOf } from './common.js'

export const documentTypes = catalog<ApDocumentType>({
  table: apDocumentTypes, entity: 'tipo_comprobante', noun: 'un tipo de comprobante', label: 'El tipo de comprobante',
  validate(_ctx, input) {
    if (input['effect'] === 'decrease' && !input['isNote']) {
      throw new RuleError('Un tipo que disminuye la deuda debe aplicarse a otro comprobante (nota de crédito).', 400, 'type_invalid')
    }
  },
})

export function listSuppliers(ctx: Ctx, onlyId?: string): Supplier[] {
  const names = accountNames(ctx)
  const fallback = setting<string | null>(ctx, 'payableAccountId')
  const docs = ctx.db.select().from(d).where(and(eq(d.empresaId, ctx.empresaId), onlyId ? eq(d.partyId, onlyId) : undefined)).all()
  const balances = balancesAt(ctx, docs)
  const owed = new Map<string, Money>()
  for (const x of docs) owed.set(x.partyId, addMoney(owed.get(x.partyId) ?? 0, balances.get(x.id)!.balance))
  return ctx.db.select({ p: party, t }).from(party).leftJoin(t, and(eq(t.partyId, party.id), eq(t.empresaId, ctx.empresaId)))
    .where(and(eq(party.empresaId, ctx.empresaId), onlyId ? eq(party.id, onlyId) : eq(party.isSupplier, true)))
    .orderBy(asc(party.name)).all()
    .map(({ p: x, t: s }) => ({
      partyId: x.id, code: x.code, name: x.name, nrc: x.nrc, nit: x.nit, isActive: x.isActive, isLargeTaxpayer: x.isLargeTaxpayer,
      accountId: s?.accountId ?? null, accountCode: s?.accountId ? names.get(s.accountId)?.code ?? null : null,
      effectiveAccountId: s?.accountId ?? fallback, expenseAccountId: s?.expenseAccountId ?? null,
      creditDays: s?.creditDays ?? 0, bankAccount: s?.bankAccount ?? null, balance: owed.get(x.id) ?? ZERO,
    }))
}

export function saveTerms(ctx: Ctx, partyId: string, input: z.output<typeof supplierTermsInput>): Supplier {
  supplierRow(ctx, partyId)
  assertAccount(ctx, input.accountId, 'cuenta del proveedor', ['pasivo'])
  assertAccount(ctx, input.expenseAccountId, 'cuenta de gasto')
  inTx(ctx, (tx) => {
    const before = termsOf(tx, partyId)
    const values = {
      accountId: input.accountId ?? null, expenseAccountId: input.expenseAccountId ?? null, creditDays: input.creditDays,
      bankAccount: input.bankAccount ?? null, updatedAt: nowIso(),
    }
    if (before) tx.db.update(t).set(values).where(eq(t.id, before.id)).run()
    else tx.db.insert(t).values({ ...values, id: newId(), empresaId: tx.empresaId, partyId, createdAt: values.updatedAt }).run()
    auditIn(tx, 'modificar', 'condiciones_proveedor', partyId, { before, after: input })
  })
  return listSuppliers(ctx, partyId)[0]!
}
