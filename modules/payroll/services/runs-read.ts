import { and, asc, count, desc, eq, inArray, like } from 'drizzle-orm'
import type { RunDetail, RunItem, RunLine, RunSummary, RunType } from '@accounting/shared'
import type { LedgerPosting } from '@accounting/shared/server'
import {
  payConcepts as c, payDepartments as d, payEmployees as e, payPositions as p, payRunItems as i, payRunLines as l, payRuns as r,
} from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { canSeeSalaries } from './common.js'
import { fullName } from './employees.js'
import { activeNovelties, metaOf, runRow, type RunRow } from './run-store.js'

function summary(run: RunRow, employees: number, visible: boolean): RunSummary {
  const m = (v: string) => (visible ? v : null)
  return {
    id: run.id, type: run.type, label: run.label, period: run.period, fortnight: run.fortnight, dateFrom: run.dateFrom,
    dateTo: run.dateTo, payDate: run.payDate, status: run.status, employees, gross: m(run.gross), deductions: m(run.deductions),
    net: m(run.net), employerCost: m(run.employerCost), isPosted: run.isPosted, hasUnconfirmedParams: run.hasUnconfirmedParams,
  }
}

export function listRuns(ctx: Ctx, q: { type?: RunType; year?: string } = {}): RunSummary[] {
  const conds = [eq(r.empresaId, ctx.empresaId)]
  if (q.type) conds.push(eq(r.type, q.type))
  if (q.year) conds.push(like(r.period, `${q.year}-%`))
  const rows = ctx.db.select({ r, n: count(l.id) }).from(r).leftJoin(l, eq(l.runId, r.id)).where(and(...conds))
    .groupBy(r.id).orderBy(desc(r.period), desc(r.dateFrom), desc(r.createdAt)).all()
  const visible = canSeeSalaries(ctx)
  return rows.map((x) => summary(x.r, x.n, visible))
}

export function runLines(ctx: Ctx, runId: string): RunLine[] {
  const visible = canSeeSalaries(ctx)
  const m = (v: string) => (visible ? v : null)
  const lines = ctx.db.select({ l, e, d: d.name, p: p.name }).from(l).innerJoin(e, eq(e.id, l.employeeId))
    .leftJoin(d, eq(d.id, l.departmentId)).leftJoin(p, eq(p.id, e.positionId))
    .where(and(eq(l.runId, runId), eq(l.empresaId, ctx.empresaId))).orderBy(asc(e.code)).all()
  const items = new Map<string, RunItem[]>()
  if (lines.length) {
    const rows = ctx.db.select({ i, c }).from(i).innerJoin(c, eq(c.id, i.conceptId))
      .where(inArray(i.lineId, lines.map((x) => x.l.id))).orderBy(asc(i.sort)).all()
    for (const x of rows) {
      items.set(x.i.lineId, [...(items.get(x.i.lineId) ?? []), {
        id: x.i.id, conceptId: x.i.conceptId, code: x.c.code, name: x.c.name, kind: x.i.kind, quantity: x.i.quantity,
        amount: m(x.i.amount), note: x.i.note,
      }])
    }
  }
  return lines.map((x) => ({
    id: x.l.id, employeeId: x.l.employeeId, employeeCode: x.e.code, employeeName: fullName(x.e), departmentName: x.d,
    positionName: x.p, daysWorked: x.l.daysWorked, salary: m(x.l.salary), gross: m(x.l.gross), deductions: m(x.l.deductions),
    net: m(x.l.net), employerCost: m(x.l.employerCost), isssBase: m(x.l.isssBase), pensionBase: m(x.l.pensionBase),
    taxBase: m(x.l.taxBase), warnings: JSON.parse(x.l.warnings) as string[], items: items.get(x.l.id) ?? [],
  }))
}

export function getRun(ctx: Ctx, id: string): RunDetail {
  const run = runRow(ctx, id)
  const lines = runLines(ctx, id)
  const visible = canSeeSalaries(ctx)
  const entry = run.isPosted ? ctx.services.require<LedgerPosting>('ledger', ctx).find({ source: 'nomina', sourceRef: id }) : null
  return {
    ...summary(run, lines.length, visible), severance: metaOf(run), voidReason: run.voidReason, lines,
    novelties: activeNovelties(ctx, id).map((x) => ({
      id: x.id, employeeId: x.employeeId, kind: x.kind, conceptId: x.conceptId, overtimeCode: x.overtimeCode,
      quantity: x.quantity, amount: visible ? x.amount : null, note: x.note,
    })),
    entry: entry ? { number: entry.number, period: entry.period } : null,
  }
}
