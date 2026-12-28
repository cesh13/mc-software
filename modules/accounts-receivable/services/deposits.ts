import { and, desc, eq, gte, lte, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { addMoney, formatDmy, type Deposit, type depositInput } from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { arDeposits as b, arReceipts as r } from '../schema.js'
import { assertAccount, auditIn, fail, inTx, nextNumber, periodsOf, type Ctx } from '../lib/context.js'
import { receiptRow } from './applications.js'
import { postEntry, voidDate, voidEntry } from './posting.js'

// Remesa: cash and checks received go to the bank account.
export function createDeposit(ctx: Ctx, input: z.output<typeof depositInput>): string {
  assertAccount(ctx, input.accountId)
  return inTx(ctx, (tx) => {
    periodsOf(tx).assertOpen(input.date, ['ar'])
    const receipts = [...new Set(input.receiptIds)].map((id) => receiptRow(tx, id))
    for (const x of receipts) {
      if (x.status !== 'vigente' || x.voidedOn) throw fail(`El recibo ${x.number} no está vigente.`, 'receipt_void')
      if (x.form !== 'EF' && x.form !== 'CH') throw fail(`El recibo ${x.number} ya entró al banco directamente.`, 'receipt_in_bank')
      if (x.depositId) throw fail(`El recibo ${x.number} ya está en otra remesa.`, 'receipt_deposited')
      if (x.date > input.date) throw fail(`El recibo ${x.number} es posterior a la remesa.`, 'invalid_date')
      if (x.checkDate && x.checkDate > input.date) throw fail(`El cheque ${x.checkNumber} se puede cobrar hasta el ${formatDmy(x.checkDate)}.`, 'check_postdated')
    }
    const sum = (form: string) => addMoney(...receipts.filter((x) => x.form === form).map((x) => x.amount))
    const [cash, checks] = [sum('EF'), sum('CH')]
    const total = addMoney(cash, checks)
    const id = newId()
    const number = nextNumber(tx, 'deposit')
    tx.db.insert(b).values({
      id, empresaId: tx.empresaId, number, date: input.date, accountId: input.accountId, collectorId: input.collectorId, reference: input.reference,
      cash, checks, total, createdBy: tx.userId, createdAt: nowIso(),
    }).run()
    for (const x of receipts) {
      tx.db.update(r).set({ depositId: id, checkStatus: x.form === 'CH' ? 'depositado' : null, updatedAt: nowIso() }).where(eq(r.id, x.id)).run()
    }
    postEntry(tx, id, input.date, `Remesa ${number}${input.reference ? ` ${input.reference}` : ''}`,
      [{ accountId: input.accountId, amount: total }], receipts.map((x) => ({ accountId: x.accountId, amount: x.amount })))
    auditIn(tx, 'crear', 'remesa', id, { ...input, total })
    return id
  })
}

function depositRow(ctx: Ctx, id: string) {
  const row = ctx.db.select().from(b).where(and(eq(b.id, id), eq(b.empresaId, ctx.empresaId))).get()
  if (!row) throw fail('La remesa no existe.', 'not_found', 404)
  return row
}
export const depositAccount = (ctx: Ctx, id: string): string => depositRow(ctx, id).accountId

export function voidDeposit(ctx: Ctx, id: string, reason: string): void {
  const row = depositRow(ctx, id)
  if (row.status !== 'vigente') throw fail('La remesa ya está anulada.', 'already_void')
  inTx(ctx, (tx) => {
    const receipts = tx.db.select().from(r).where(eq(r.depositId, id)).all()
    if (receipts.some((x) => x.checkStatus === 'rechazado')) throw fail('La remesa tiene un cheque rechazado; no se puede anular.', 'check_rejected')
    const on = voidDate(tx, row.date)
    for (const x of receipts) {
      tx.db.update(r).set({ depositId: null, checkStatus: x.form === 'CH' ? 'cartera' : null, updatedAt: nowIso() }).where(eq(r.id, x.id)).run()
    }
    tx.db.update(b).set({ status: 'anulado', voidReason: reason }).where(eq(b.id, id)).run()
    voidEntry(tx, id, on, reason)
    auditIn(tx, 'anular', 'remesa', id, { reason })
  })
}

export function listDeposits(ctx: Ctx, q: { from?: string; to?: string }): Deposit[] {
  const counts = new Map(ctx.db.select({ id: r.depositId, n: sql<number>`count(*)` }).from(r).where(eq(r.empresaId, ctx.empresaId)).groupBy(r.depositId).all().map((x) => [x.id, x.n]))
  return ctx.db.select().from(b).where(and(eq(b.empresaId, ctx.empresaId), q.from ? gte(b.date, q.from) : undefined, q.to ? lte(b.date, q.to) : undefined))
    .orderBy(desc(b.date), desc(b.number)).limit(1000).all().map((x) => ({
      id: x.id, number: x.number, date: x.date, accountId: x.accountId, reference: x.reference, cash: x.cash, checks: x.checks, total: x.total,
      status: x.status, receipts: counts.get(x.id) ?? 0,
    }))
}
