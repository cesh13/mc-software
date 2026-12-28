import { and, asc, count, desc, eq, isNull } from 'drizzle-orm'
import { addMoney, type SeveranceMeta } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payDepartments as d, payEmployees as e, payRunItems as i, payRunLines as l, payRuns as r, payVacations as v } from '../schema.js'
import { calcAguinaldo, calcSeverance } from '../lib/calc/benefits.js'
import { calcPlanilla } from '../lib/calc/planilla.js'
import type { CalcInput, CalcLine } from '../lib/calc/types.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { listAbsences, listVacations } from './absences.js'
import { conceptMap } from './concepts.js'
import { salaryAt, type EmployeeRow } from './employees.js'
import { paramsAt, type InForce } from './params.js'
import { priorAmounts } from './prior.js'
import { dueRecurring, loanBalances } from './recurring.js'
import { activeNovelties, assertEditable, metaOf, runRow, type RunRow } from './run-store.js'

export type Computed = { employee: EmployeeRow; line: CalcLine }

const paysIn = (emp: EmployeeRow, run: RunRow, cutoff: string, meta: SeveranceMeta | null): boolean => {
  if (meta) return emp.id === meta.employeeId
  if (!emp.isActive && !emp.terminationDate) return false
  if (run.type === 'aguinaldo') {
    return emp.hireDate <= cutoff && !emp.terminationDate && !emp.noAguinaldo && !emp.isEventual
  }
  // Someone who left within the period is paid by the liquidation.
  return emp.hireDate <= run.dateTo && (!emp.terminationDate || emp.terminationDate > run.dateTo)
    && (run.fortnight === 0) === (emp.frequency === 'mensual')
}

function assertFirstFortnightClosed(ctx: Ctx, run: RunRow): void {
  if (run.type !== 'planilla' || run.fortnight !== 2) return
  const open = ctx.db.select().from(r)
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.type, 'planilla'), eq(r.period, run.period), eq(r.fortnight, 1))).all()
    .find((x) => x.status === 'borrador' || x.status === 'calculada')
  if (open) throw new RuleError('Cierre primero la 1.ª quincena: los límites de ISSS y la renta dependen de ella.', 409, 'first_fortnight_open')
}

// Every line of the run, in memory. Nothing is written.
export function computeRun(ctx: Ctx, run: RunRow): { lines: Computed[]; params: InForce } {
  assertFirstFortnightClosed(ctx, run)
  const meta = metaOf(run)
  const at = run.type === 'planilla' ? run.dateTo : run.payDate
  const params = paramsAt(ctx, at)
  const concepts = conceptMap(ctx)
  const prior = priorAmounts(ctx, run.period)
  const novelties = activeNovelties(ctx, run.id)
  const fortnight = (run.fortnight ?? 0) as 0 | 1 | 2
  const recurring = run.type === 'planilla' ? dueRecurring(ctx, { dateFrom: run.dateFrom, dateTo: run.dateTo, fortnight }) : new Map()
  const headcount = ctx.db.select({ n: count() }).from(e)
    .where(and(eq(e.empresaId, ctx.empresaId), eq(e.isActive, true), eq(e.isEventual, false), isNull(e.terminationDate))).get()?.n ?? 0
  const cutoff = `${run.dateFrom.slice(0, 4)}-${params.values.aguinaldo.cutoff}`

  const employees = ctx.db.select().from(e).where(eq(e.empresaId, ctx.empresaId)).orderBy(asc(e.code)).all()
    .filter((emp) => paysIn(emp, run, cutoff, meta))
  const stranger = novelties.find((x) => !employees.some((emp) => emp.id === x.employeeId))
  const lines = employees.map((emp): Computed => {
    const salary = salaryAt(ctx, emp.id, meta?.date ?? (run.type === 'aguinaldo' ? run.payDate : run.dateTo))
    if (!salary) throw new RuleError(`El empleado ${emp.code} no tiene sueldo vigente en ese período.`, 409, 'salary_missing')
    const input: CalcInput = {
      employee: { ...emp, salary }, params: params.values, concepts, prior: prior(emp.id), headcount,
      novelties: novelties.filter((x) => x.employeeId === emp.id), recurring: recurring.get(emp.id) ?? [],
    }
    if (run.type === 'aguinaldo') return { employee: emp, line: calcAguinaldo({ ...input, year: Number(run.dateFrom.slice(0, 4)) }) }
    if (meta) {
      const lastVacation = ctx.db.select({ to: v.serviceTo }).from(v)
        .where(and(eq(v.employeeId, emp.id), eq(v.isActive, true))).orderBy(desc(v.serviceTo)).limit(1).get()?.to ?? null
      return {
        employee: emp,
        line: calcSeverance({ ...input, recurring: meta.chargeLoans ? loanBalances(ctx, emp.id) : [], meta, lastVacation }),
      }
    }
    return {
      employee: emp,
      line: calcPlanilla({
        ...input, dateFrom: run.dateFrom, dateTo: run.dateTo, fortnight,
        absences: listAbsences(ctx, { employeeId: emp.id, from: run.dateFrom, to: run.dateTo }),
        vacations: listVacations(ctx, { employeeId: emp.id }),
      }),
    }
  })
  if (stranger) {
    throw new RuleError('Hay novedades de un empleado que no entra en esta planilla; quítelas o revise la ficha del empleado.', 409, 'novelty_orphan')
  }
  return { lines, params }
}

const sum = (lines: Computed[], k: 'gross' | 'deductions' | 'net' | 'employerCost') => addMoney('0.00', ...lines.map((x) => x.line[k]))

// Rebuilds the lines of an open run. The previous ones were a draft, not a record.
export function calculateRun(ctx: Ctx, id: string): void {
  const run = runRow(ctx, id)
  assertEditable(run)
  const { lines, params } = computeRun(ctx, run)
  if (!lines.length) throw new RuleError('No hay empleados para esta planilla.', 409, 'run_empty')
  const costCenter = new Map(ctx.db.select().from(d).where(eq(d.empresaId, ctx.empresaId)).all().map((x) => [x.id, x.costCenterId]))
  const now = nowIso()
  inTx(ctx, (tx) => {
    for (const old of tx.db.select({ id: l.id }).from(l).where(eq(l.runId, id)).all()) {
      tx.db.delete(i).where(eq(i.lineId, old.id)).run()
    }
    tx.db.delete(l).where(eq(l.runId, id)).run()
    for (const { employee: emp, line } of lines) {
      const lineId = newId()
      const { items, warnings, ...values } = line
      tx.db.insert(l).values({
        ...values, id: lineId, empresaId: tx.empresaId, runId: id, employeeId: emp.id, departmentId: emp.departmentId,
        costCenterId: emp.departmentId ? costCenter.get(emp.departmentId) ?? null : null,
        pension: emp.pension, isEventual: emp.isEventual, warnings: JSON.stringify(warnings),
      }).run()
      for (const item of items) tx.db.insert(i).values({ ...item, id: newId(), empresaId: tx.empresaId, lineId }).run()
    }
    tx.db.update(r).set({
      status: 'calculada', params: JSON.stringify(params.values), hasUnconfirmedParams: params.unconfirmed.length > 0,
      gross: sum(lines, 'gross'), deductions: sum(lines, 'deductions'), net: sum(lines, 'net'), employerCost: sum(lines, 'employerCost'),
      calculatedBy: tx.userId, calculatedAt: now, updatedAt: now,
    }).where(eq(r.id, id)).run()
    auditIn(tx, 'calcular', 'planilla', id, { employees: lines.length, unconfirmed: params.unconfirmed })
  })
}
