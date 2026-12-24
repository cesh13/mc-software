import { and, eq, isNull } from 'drizzle-orm'
import { nowIso, RuleError, type LedgerPosting } from '@accounting/shared/server'
import { payEmployees as e, payRunItems as i, payRunLines as l, payRuns as r, payVacations as v } from '../schema.js'
import { auditIn, inTx, periodsOf, type Ctx } from '../lib/context.js'
import { computeRun, type Computed } from './calculate.js'
import { laterClosedRun, metaOf, runRow, type RunRow } from './run-store.js'

type Fingerprint = { employeeId: string; net: string; employerCost: string; items: { conceptId: string; amount: string }[] }

const sorted = (rows: Fingerprint[]) => JSON.stringify(rows
  .map((x) => ({ ...x, items: x.items.map((y) => `${y.conceptId}:${y.amount}`).sort() }))
  .sort((a, b) => (a.employeeId < b.employeeId ? -1 : 1)))

// Employees, salaries, absences or rates may have changed since the last
// calculation: what is closed must be what the data says now.
function assertUpToDate(ctx: Ctx, run: RunRow, now: Computed[]): string[] {
  const saved = ctx.db.select().from(l).where(eq(l.runId, run.id)).all()
  const items = ctx.db.select({ i }).from(i).innerJoin(l, eq(l.id, i.lineId)).where(eq(l.runId, run.id)).all().map((x) => x.i)
  const before = sorted(saved.map((x) => ({
    employeeId: x.employeeId, net: x.net, employerCost: x.employerCost, items: items.filter((y) => y.lineId === x.id),
  })))
  const after = sorted(now.map((x) => ({ employeeId: x.employee.id, net: x.line.net, employerCost: x.line.employerCost, items: x.line.items })))
  if (before !== after) {
    throw new RuleError('Los datos cambiaron desde el último cálculo. Calcule la planilla de nuevo antes de cerrarla.', 409, 'run_stale')
  }
  return saved.map((x) => x.employeeId)
}

export function closeRun(ctx: Ctx, id: string): void {
  const run = runRow(ctx, id)
  if (run.status !== 'calculada') throw new RuleError('La planilla no ha sido calculada.', 409, 'run_not_calculated')
  periodsOf(ctx).assertOpen(run.period, ['payroll'])
  const { lines } = computeRun(ctx, run)
  const employeeIds = assertUpToDate(ctx, run, lines)
  const negative = lines.find((x) => x.line.net.startsWith('-'))
  if (negative) throw new RuleError(`El líquido del empleado ${negative.employee.code} es negativo; revise sus descuentos.`, 409, 'net_negative')
  const later = laterClosedRun(ctx, run, employeeIds)
  if (later) throw new RuleError(`Ya está cerrada una planilla posterior (${later.label}); reábrala primero.`, 409, 'later_run_closed')
  const now = nowIso()
  inTx(ctx, (tx) => {
    tx.db.update(r).set({ status: 'cerrada', closedBy: tx.userId, closedAt: now, updatedAt: now }).where(eq(r.id, id)).run()
    if (run.type === 'planilla') {
      for (const x of tx.db.select().from(v).where(and(eq(v.empresaId, tx.empresaId), eq(v.isActive, true), isNull(v.runId))).all()) {
        if (x.startDate >= run.dateFrom && x.startDate <= run.dateTo && employeeIds.includes(x.employeeId)) {
          tx.db.update(v).set({ runId: id, updatedAt: now }).where(eq(v.id, x.id)).run()
        }
      }
    }
    const meta = metaOf(run)
    if (meta) tx.db.update(e).set({ terminationDate: meta.date, isActive: false, updatedAt: now }).where(eq(e.id, meta.employeeId)).run()
    auditIn(tx, 'cerrar', 'planilla', id, { label: run.label, employees: lines.length })
  })
}

export function reopenRun(ctx: Ctx, id: string, reason: string): void {
  const run = runRow(ctx, id)
  if (run.status !== 'cerrada') throw new RuleError('La planilla no está cerrada.', 409, 'run_not_closed')
  periodsOf(ctx).assertOpen(run.period, run.isPosted ? ['payroll', 'gl'] : ['payroll'])
  const employeeIds = ctx.db.select({ id: l.employeeId }).from(l).where(eq(l.runId, id)).all().map((x) => x.id)
  const later = laterClosedRun(ctx, run, employeeIds)
  if (later) throw new RuleError(`Reabra primero la planilla posterior: ${later.label}.`, 409, 'later_run_closed')
  const now = nowIso()
  inTx(ctx, (tx) => {
    if (run.isPosted) {
      tx.services.require<LedgerPosting>('ledger', tx).void({ source: 'nomina', sourceRef: id }, { date: run.payDate, reason })
    }
    tx.db.update(r).set({ status: 'calculada', isPosted: false, closedBy: null, closedAt: null, updatedAt: now }).where(eq(r.id, id)).run()
    tx.db.update(v).set({ runId: null, updatedAt: now }).where(eq(v.runId, id)).run()
    const meta = metaOf(run)
    if (meta) tx.db.update(e).set({ terminationDate: null, isActive: true, updatedAt: now }).where(eq(e.id, meta.employeeId)).run()
    auditIn(tx, 'reabrir', 'planilla', id, { label: run.label, reason, hadEntry: run.isPosted })
  })
}
