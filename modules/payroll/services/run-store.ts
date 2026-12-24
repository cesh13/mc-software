import { and, desc, eq, inArray, ne } from 'drizzle-orm'
import { SEVERANCE_LABELS, periodLabel, type SeveranceMeta, type payRunInput } from '@accounting/shared'
import type { z } from 'zod'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payNovelties as n, payRunLines as l, payRuns as r } from '../schema.js'
import { periodWindow } from '../lib/calc/dates.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { notFound } from './common.js'
import { employeeRow, fullName } from './employees.js'

export type RunRow = typeof r.$inferSelect
export const metaOf = (run: RunRow): SeveranceMeta | null => (run.meta ? (JSON.parse(run.meta) as SeveranceMeta) : null)

export function runRow(ctx: Ctx, id: string): RunRow {
  const row = ctx.db.select().from(r).where(and(eq(r.id, id), eq(r.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('La planilla')
  return row
}

export function assertEditable(run: RunRow): void {
  if (run.status === 'cerrada') throw new RuleError('La planilla ya fue cerrada; solo se puede consultar.', 409, 'run_closed')
  if (run.status === 'anulada') throw new RuleError('La planilla está anulada.', 409, 'run_void')
}

type Values = Pick<RunRow, 'label' | 'period' | 'fortnight' | 'dateFrom' | 'dateTo' | 'meta'>
type Input = z.output<typeof payRunInput>

function describe(ctx: Ctx, input: Input): Values {
  if (input.type === 'planilla') {
    const part = input.fortnight === 0 ? 'Mes de' : `${input.fortnight}.ª quincena de`
    return {
      label: `${part} ${periodLabel(input.period)}`, period: input.period, fortnight: input.fortnight,
      ...periodWindow(input.period, input.fortnight), meta: null,
    }
  }
  const period = input.payDate.slice(0, 7)
  if (input.type === 'aguinaldo') {
    if (!input.payDate.startsWith(String(input.year))) throw new RuleError('El aguinaldo se paga dentro del mismo año.', 400, 'date_invalid')
    return { label: `Aguinaldo ${input.year}`, period, fortnight: null, dateFrom: `${input.year}-01-01`, dateTo: `${input.year}-12-31`, meta: null }
  }
  const s = input.severance
  const emp = employeeRow(ctx, s.employeeId)
  if (emp.terminationDate) throw new RuleError('El empleado ya está liquidado.', 409, 'employee_terminated')
  if (s.date < emp.hireDate) throw new RuleError('La fecha de retiro es anterior al ingreso.', 400, 'date_invalid')
  return {
    label: `Liquidación ${emp.code} ${fullName(emp)} (${SEVERANCE_LABELS[s.reason]})`, period, fortnight: null,
    dateFrom: s.date, dateTo: s.date, meta: JSON.stringify(s),
  }
}

function assertUnique(ctx: Ctx, input: Input, v: Values): void {
  const live = ctx.db.select().from(r)
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.type, input.type), ne(r.status, 'anulada'))).all()
  const clash = live.some((x) =>
    input.type === 'planilla' ? x.period === v.period && x.fortnight === v.fortnight
      : input.type === 'aguinaldo' ? x.dateFrom === v.dateFrom
        : metaOf(x)?.employeeId === input.severance.employeeId && x.status !== 'cerrada')
  if (clash) throw new RuleError(`Ya existe: ${v.label}.`, 409, 'run_duplicate')
}

export function createRun(ctx: Ctx, input: Input): string {
  const v = describe(ctx, input)
  assertUnique(ctx, input, v)
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    tx.db.insert(r).values({
      ...v, id, empresaId: tx.empresaId, type: input.type, payDate: input.payDate, status: 'borrador',
      createdBy: tx.userId, createdAt: now, updatedAt: now,
    }).run()
    auditIn(tx, 'generar', 'planilla', id, { type: input.type, label: v.label })
  })
  return id
}

export function voidRun(ctx: Ctx, id: string, reason: string): void {
  assertEditable(runRow(ctx, id))
  inTx(ctx, (tx) => {
    tx.db.update(r).set({ status: 'anulada', voidReason: reason, updatedAt: nowIso() }).where(eq(r.id, id)).run()
    auditIn(tx, 'anular', 'planilla', id, { reason })
  })
}

export const activeNovelties = (ctx: Ctx, runId: string) =>
  ctx.db.select().from(n).where(and(eq(n.runId, runId), eq(n.empresaId, ctx.empresaId), eq(n.isActive, true))).orderBy(n.createdAt).all()

// A payroll closed after this one already used its accumulated amounts (monthly
// ceilings, income tax of the year, loan balances): they must be undone in order.
export function laterClosedRun(ctx: Ctx, run: RunRow, employeeIds: string[]): RunRow | undefined {
  if (!employeeIds.length) return undefined
  const after = (x: RunRow) => run.closedAt
    ? x.closedAt! > run.closedAt
    : run.type === 'planilla' && x.type === 'planilla' && x.dateTo > run.dateTo
  return ctx.db.selectDistinct({ r }).from(r).innerJoin(l, eq(l.runId, r.id))
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.status, 'cerrada'), ne(r.id, run.id), inArray(l.employeeId, employeeIds)))
    .orderBy(desc(r.closedAt)).all().map((x) => x.r).find(after)
}
