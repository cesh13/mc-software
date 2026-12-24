import { and, asc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  addMoney, compareMoney, isZeroMoney, type CreditCheck, type CustomerTerms, type customerTermsInput, type Money, type Salesperson, type salespersonInput,
} from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { arCustomerTerms as t, arSalespeople as s } from '../schema.js'
import { assertAccount, auditIn, fail, inTx, MODULE, partiesOf, settingAccount, settingsOf, type Ctx } from '../lib/context.js'
import { applied, documentsAt, isDebit, openAmount, partyBalance } from './balances.js'

export function termsOf(ctx: Ctx, partyId: string): CustomerTerms {
  const row = ctx.db.select().from(t).where(and(eq(t.empresaId, ctx.empresaId), eq(t.partyId, partyId))).get()
  if (row) {
    const { id: _i, empresaId: _e, updatedAt: _u, ...terms } = row
    return terms
  }
  return { partyId, creditLimit: null, creditDays: 0, salespersonId: null, accountId: null, priceListId: null, isExempt: false, isSuspended: false, notes: null }
}

export function saveTerms(ctx: Ctx, partyId: string, input: z.output<typeof customerTermsInput>): CustomerTerms {
  const party = partiesOf(ctx).get(ctx.db, partyId)
  if (!party?.isCustomer) throw fail('El cliente no existe.', 'party_invalid', 404)
  assertAccount(ctx, input.accountId)
  if (input.salespersonId) salesperson(ctx, input.salespersonId)
  const before = termsOf(ctx, partyId)
  inTx(ctx, (tx) => {
    const values = { ...input, updatedAt: nowIso() }
    tx.db.insert(t).values({ id: newId(), empresaId: tx.empresaId, partyId, ...values })
      .onConflictDoUpdate({ target: [t.empresaId, t.partyId], set: values }).run()
    auditIn(tx, 'modificar', 'condiciones_cliente', partyId, { before, after: input })
  })
  return termsOf(ctx, partyId)
}

export const accountFor = (ctx: Ctx, partyId: string): string =>
  termsOf(ctx, partyId).accountId ?? settingAccount(ctx, 'receivableAccountId', 'cuenta de clientes')

// CXC: warns or blocks by policy; a suspended customer never gets credit.
export function creditCheck(ctx: Ctx, q: { partyId: string; amount: Money; date: string }): CreditCheck {
  const terms = termsOf(ctx, q.partyId)
  const balance = partyBalance(ctx, q.partyId)
  const used = applied(ctx)
  const overdue = addMoney(...documentsAt(ctx, q.partyId)
    .filter((d) => isDebit(d.kind) && (d.dueDate ?? d.date) < q.date).map((d) => openAmount(d, used)))
  const result = { balance, overdue, limit: terms.creditLimit }
  if (terms.isSuspended) return { ...result, level: 'bloqueo', messages: ['El cliente tiene el crédito suspendido.'] }
  const policy = settingsOf(ctx).get<'ninguna' | 'advertir' | 'bloquear'>(MODULE, 'creditPolicy')
  const messages: string[] = []
  const after = addMoney(balance, q.amount)
  if (terms.creditLimit && compareMoney(after, terms.creditLimit) > 0) {
    messages.push(`Con esta venta el cliente debería ${after} y su límite de crédito es ${terms.creditLimit}.`)
  }
  if (!isZeroMoney(overdue)) messages.push(`El cliente tiene ${overdue} vencido.`)
  if (!messages.length || policy === 'ninguna') return { ...result, level: 'ok', messages: [] }
  return { ...result, level: policy === 'bloquear' ? 'bloqueo' : 'aviso', messages }
}

// ── Salespeople and collectors ──────────────────────────────────────────
const cols = { id: s.id, code: s.code, name: s.name, isActive: s.isActive }
export const listSalespeople = (ctx: Ctx, inactive: boolean): Salesperson[] =>
  ctx.db.select(cols).from(s).where(and(eq(s.empresaId, ctx.empresaId), inactive ? undefined : eq(s.isActive, true))).orderBy(asc(s.code)).all()

export function salesperson(ctx: Ctx, id: string): Salesperson {
  const row = ctx.db.select(cols).from(s).where(and(eq(s.id, id), eq(s.empresaId, ctx.empresaId))).get()
  if (!row) throw fail('El vendedor no existe.', 'not_found', 404)
  return row
}

export function saveSalesperson(ctx: Ctx, input: z.output<typeof salespersonInput>, id?: string): Salesperson {
  if (id) salesperson(ctx, id)
  const code = input.code.toUpperCase()
  const dup = ctx.db.select({ id: s.id }).from(s).where(and(eq(s.empresaId, ctx.empresaId), eq(s.code, code))).get()
  if (dup && dup.id !== id) throw fail(`Ya existe un vendedor con el código ${code}.`, 'code_duplicate')
  const rowId = id ?? newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    if (id) tx.db.update(s).set({ ...input, code, updatedAt: now }).where(eq(s.id, id)).run()
    else tx.db.insert(s).values({ id: rowId, empresaId: tx.empresaId, ...input, code, createdAt: now, updatedAt: now }).run()
    auditIn(tx, id ? 'modificar' : 'crear', 'vendedor', rowId, input)
  })
  return salesperson(ctx, rowId)
}
export function setSalespersonActive(ctx: Ctx, id: string, isActive: boolean): Salesperson {
  salesperson(ctx, id)
  inTx(ctx, (tx) => {
    tx.db.update(s).set({ isActive, updatedAt: nowIso() }).where(eq(s.id, id)).run()
    auditIn(tx, isActive ? 'reactivar' : 'desactivar', 'vendedor', id)
  })
  return salesperson(ctx, id)
}
