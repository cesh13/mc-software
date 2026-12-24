import { and, asc, eq, inArray } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import type { z } from 'zod'
import { compareMoney, subMoney, toMoney, type Recurring, type recurringInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payConcepts as c, payEmployees as e, payRecurring as r, payRunItems as i, payRunLines as l, payRuns as run } from '../schema.js'
import type { RecurringCalc } from '../lib/calc/types.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { canSeeSalaries, notFound } from './common.js'
import { assertTypable } from './concepts.js'
import { employeeRow, fullName } from './employees.js'

// Charged so far, by recurring id: only closed runs count.
function appliedTotals(ctx: Ctx, ids: string[]): Map<string, string> {
  const out = new Map<string, Decimal>()
  if (!ids.length) return new Map()
  const rows = ctx.db.select({ id: i.recurringId, amount: i.amount }).from(i)
    .innerJoin(l, eq(l.id, i.lineId)).innerJoin(run, eq(run.id, l.runId))
    .where(and(eq(i.empresaId, ctx.empresaId), eq(run.status, 'cerrada'), inArray(i.recurringId, ids))).all()
  for (const x of rows) out.set(x.id!, (out.get(x.id!) ?? new Decimal(0)).plus(x.amount))
  return new Map([...out].map(([k, v]) => [k, toMoney(v)]))
}

export function listRecurring(ctx: Ctx, q: { employeeId?: string; inactive?: boolean } = {}): Recurring[] {
  const conds = [eq(r.empresaId, ctx.empresaId)]
  if (q.employeeId) conds.push(eq(r.employeeId, q.employeeId))
  if (!q.inactive) conds.push(eq(r.isActive, true))
  const rows = ctx.db.select({ r, e, c }).from(r).innerJoin(e, eq(e.id, r.employeeId)).innerJoin(c, eq(c.id, r.conceptId))
    .where(and(...conds)).orderBy(asc(e.code), asc(c.sort)).all()
  const applied = appliedTotals(ctx, rows.map((x) => x.r.id))
  const visible = canSeeSalaries(ctx)
  return rows.map((x) => {
    const done = applied.get(x.r.id) ?? '0.00'
    return {
      id: x.r.id, employeeId: x.r.employeeId, employeeCode: x.e.code, employeeName: fullName(x.e), conceptId: x.r.conceptId,
      conceptName: x.c.name, kind: x.c.kind, amount: visible ? x.r.amount : null, schedule: x.r.schedule,
      startDate: x.r.startDate, endDate: x.r.endDate, total: visible ? x.r.total : null, applied: visible ? done : null,
      balance: visible && x.r.total ? subMoney(x.r.total, done) : null, reference: x.r.reference, isActive: x.r.isActive,
    }
  })
}

type Input = z.output<typeof recurringInput>

function validate(ctx: Ctx, v: Input): void {
  employeeRow(ctx, v.employeeId)
  assertTypable(ctx, v.conceptId)
  if (new Decimal(v.amount).lte(0)) throw new RuleError('El monto debe ser mayor que cero.', 400, 'amount_invalid')
  if (v.total && compareMoney(v.total, v.amount) < 0) throw new RuleError('La cuota no puede ser mayor que el total.', 400, 'amount_invalid')
  if (v.endDate && v.endDate < v.startDate) throw new RuleError('La fecha final no puede ser menor que la inicial.', 400, 'date_invalid')
}

function row(ctx: Ctx, id: string) {
  const found = ctx.db.select().from(r).where(and(eq(r.id, id), eq(r.empresaId, ctx.empresaId))).get()
  if (!found) throw notFound('El descuento o ingreso')
  return found
}

export function saveRecurring(ctx: Ctx, input: Input, id?: string): Recurring[] {
  validate(ctx, input)
  const now = nowIso()
  if (id) {
    const before = row(ctx, id)
    if (before.employeeId !== input.employeeId || before.conceptId !== input.conceptId) {
      throw new RuleError('No se puede cambiar el empleado ni el concepto; desactívelo y agregue otro.', 409, 'recurring_locked')
    }
  }
  const key = id ?? newId()
  inTx(ctx, (tx) => {
    if (id) tx.db.update(r).set({ ...input, updatedAt: now }).where(eq(r.id, id)).run()
    else tx.db.insert(r).values({ ...input, id: key, empresaId: tx.empresaId, createdAt: now, updatedAt: now }).run()
    auditIn(tx, id ? 'modificar' : 'crear', 'descuento_fijo', key, { employeeId: input.employeeId, conceptId: input.conceptId })
  })
  return listRecurring(ctx, { employeeId: input.employeeId, inactive: true })
}

export function setRecurringActive(ctx: Ctx, id: string, active: boolean): Recurring[] {
  const { employeeId } = row(ctx, id)
  inTx(ctx, (tx) => {
    tx.db.update(r).set({ isActive: active, updatedAt: nowIso() }).where(eq(r.id, id)).run()
    auditIn(tx, active ? 'reactivar' : 'desactivar', 'descuento_fijo', id)
  })
  return listRecurring(ctx, { employeeId, inactive: true })
}

const remaining = (x: typeof r.$inferSelect, done: string) =>
  x.total ? Decimal.max(0, new Decimal(x.total).minus(done)) : null

// What each employee must be charged or paid in one payroll.
export function dueRecurring(ctx: Ctx, q: { dateFrom: string; dateTo: string; fortnight: 0 | 1 | 2 }): Map<string, RecurringCalc[]> {
  const rows = ctx.db.select().from(r).where(and(eq(r.empresaId, ctx.empresaId), eq(r.isActive, true))).all()
  const applied = appliedTotals(ctx, rows.map((x) => x.id))
  const out = new Map<string, RecurringCalc[]>()
  for (const x of rows) {
    const done = applied.get(x.id) ?? '0.00'
    if (x.startDate > q.dateTo || (x.endDate && x.endDate < q.dateFrom)) continue
    if (x.schedule === 'unica' && applied.has(x.id)) continue
    if (q.fortnight !== 0 && ((x.schedule === 'q1' && q.fortnight !== 1) || (x.schedule === 'q2' && q.fortnight !== 2))) continue
    const left = remaining(x, done)
    const amount = left ? Decimal.min(left, x.amount) : new Decimal(x.amount)
    if (amount.lte(0)) continue
    out.set(x.employeeId, [...(out.get(x.employeeId) ?? []), { id: x.id, conceptId: x.conceptId, amount: toMoney(amount), reference: x.reference }])
  }
  return out
}

// Unpaid balances of discounts with a total, for the final payment.
export function loanBalances(ctx: Ctx, employeeId: string): RecurringCalc[] {
  return listRows(ctx, employeeId).map(({ x, left }) => ({ id: x.id, conceptId: x.conceptId, amount: toMoney(left), reference: x.reference }))
}

function listRows(ctx: Ctx, employeeId: string) {
  const rows = ctx.db.select({ r }).from(r).innerJoin(c, eq(c.id, r.conceptId))
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.employeeId, employeeId), eq(r.isActive, true), eq(c.kind, 'descuento'))).all()
  const applied = appliedTotals(ctx, rows.map((x) => x.r.id))
  return rows.map(({ r: x }) => ({ x, left: remaining(x, applied.get(x.id) ?? '0.00') }))
    .filter((v): v is { x: typeof r.$inferSelect; left: Decimal } => v.left !== null && v.left.gt(0))
}
