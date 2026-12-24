import { and, asc, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  lastDayOfPeriod, moneyEquals, periodLabel, type FaRun, type faRunInput, type FaRunLine, type FaRunSummary,
} from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { glCostCentersRef as cc } from '../refs.js'
import { faAssets as a, faCategories as c, faDepreciationLines as l, faDepreciationRuns as r } from '../schema.js'
import { auditIn, inTx, periodsOf, type Ctx } from '../lib/context.js'
import { accountsById, notFound } from './common.js'
import { ledgerOf, postRun, SOURCE } from './posting.js'
import { lastRun, planRun } from './run-plan.js'

type RunRow = typeof r.$inferSelect

const gapText = (gap: string[]) =>
  gap.length <= 3 ? gap.map(periodLabel).join(', ') : `de ${periodLabel(gap[0]!)} a ${periodLabel(gap.at(-1)!)} (${gap.length} meses)`

function summary(row: RunRow, lastId: string | undefined): FaRunSummary {
  return {
    id: row.id, period: row.period, date: row.date, status: row.status, total: row.total, lineCount: row.lineCount,
    entryId: row.entryId, entryLabel: row.entryLabel, imported: row.legacyKey !== null, createdAt: row.createdAt,
    voidedAt: row.voidedAt, voidReason: row.voidReason, canVoid: row.id === lastId && row.legacyKey === null,
  }
}

export function listRuns(ctx: Ctx): FaRunSummary[] {
  const last = lastRun(ctx)?.id
  return ctx.db.select().from(r).where(eq(r.empresaId, ctx.empresaId)).orderBy(desc(r.period), desc(r.createdAt)).all()
    .map((x) => summary(x, last))
}

// Lines with their asset and codes, for the run's detail and the reports.
export function runLines(ctx: Ctx, where: ReturnType<typeof and>) {
  const accounts = accountsById(ctx)
  const code = (id: string | null) => (id ? accounts.get(id)?.code ?? null : null)
  return ctx.db.select({ line: l, run: r, asset: a, categoryName: c.name, costCenterCode: cc.code })
    .from(l).innerJoin(r, eq(r.id, l.runId)).innerJoin(a, eq(a.id, l.assetId)).innerJoin(c, eq(c.id, a.categoryId))
    .leftJoin(cc, eq(cc.id, l.costCenterId))
    .where(and(eq(r.empresaId, ctx.empresaId), where)).orderBy(asc(a.code), asc(r.period)).all()
    .map(({ line, run, asset, categoryName, costCenterCode }) => ({
      run,
      row: {
        assetId: asset.id, assetCode: asset.code, assetName: asset.name, categoryName,
        amount: line.amount, installments: line.installments, installmentNo: line.installmentNo, lifeMonths: asset.usefulLifeMonths,
        expenseAccountId: line.expenseAccountId, expenseAccountCode: code(line.expenseAccountId),
        accumAccountId: line.accumAccountId, accumAccountCode: code(line.accumAccountId),
        costCenterId: line.costCenterId, costCenterCode,
      } satisfies FaRunLine,
    }))
}

function runRow(ctx: Ctx, id: string): RunRow {
  const row = ctx.db.select().from(r).where(and(eq(r.id, id), eq(r.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('La depreciación')
  return row
}

export function getRun(ctx: Ctx, id: string): FaRun {
  return { ...summary(runRow(ctx, id), lastRun(ctx)?.id), lines: runLines(ctx, eq(l.runId, id)).map((x) => x.row) }
}

export function createRun(ctx: Ctx, input: z.output<typeof faRunInput>): FaRun {
  const id = newId()
  // Everything is checked again here, inside the transaction that posts it.
  inTx(ctx, (tx) => {
    periodsOf(tx).assertOpen(input.period, ['gl', 'fixed_assets'])
    const plan = planRun(tx, input)
    if (plan.problems.length) {
      const more = plan.problems.length > 1 ? ` (y ${plan.problems.length - 1} más)` : ''
      throw new RuleError(`${plan.problems[0]!.message}${more}`, 409, plan.problems[0]!.code)
    }
    if (plan.gap.length && !input.allowGap) {
      throw new RuleError(
        `Falta generar ${gapText(plan.gap)}. Genere esos meses primero o confirme que desea saltarlos.`, 409, 'run_gap',
      )
    }
    if (input.expectedTotal !== undefined && !moneyEquals(input.expectedTotal, plan.total)) {
      throw new RuleError('Los activos cambiaron desde la vista previa. Revísela de nuevo antes de generar.', 409, 'preview_stale')
    }
    const base = {
      id, empresaId: tx.empresaId, period: plan.period, date: plan.date, concept: plan.concept, status: 'vigente' as const,
      total: plan.total, lineCount: plan.lines.length, createdBy: tx.userId, createdAt: nowIso(),
    }
    tx.db.insert(r).values(base).run()
    for (const x of plan.lines) {
      tx.db.insert(l).values({
        id: newId(), runId: id, assetId: x.assetId, amount: x.amount, installments: x.installments, installmentNo: x.installmentNo,
        expenseAccountId: x.expenseAccountId, accumAccountId: x.accumAccountId, costCenterId: x.costCenterId,
      }).run()
    }
    const entry = plan.posts ? postRun(tx, id, plan) : null
    if (entry) tx.db.update(r).set(entry).where(eq(r.id, id)).run()
    auditIn(tx, 'generar', 'depreciacion', id, {
      period: plan.period, total: plan.total, lines: plan.lines.length, gap: plan.gap, catchUp: input.catchUp, entry: entry?.entryLabel ?? null,
    })
  })
  return getRun(ctx, id)
}

export function voidRun(ctx: Ctx, id: string, reason: string): FaRun {
  inTx(ctx, (tx) => {
    const row = runRow(tx, id)
    if (row.status === 'anulada') throw new RuleError('La depreciación ya está anulada.', 409, 'already_voided')
    if (row.legacyKey) throw new RuleError('Esta depreciación viene del sistema anterior y no se puede anular aquí.', 409, 'run_imported')
    const last = lastRun(tx)!
    if (last.id !== id) {
      throw new RuleError(`Solo se anula la última depreciación (${periodLabel(last.period)}).`, 409, 'not_last_run')
    }
    periodsOf(tx).assertOpen(row.period, ['gl', 'fixed_assets'])
    tx.db.update(r).set({ status: 'anulada', voidedBy: tx.userId, voidedAt: nowIso(), voidReason: reason }).where(eq(r.id, id)).run()
    const ref = { source: SOURCE, sourceRef: id }
    if (ledgerOf(tx).find(ref)) ledgerOf(tx).void(ref, { date: lastDayOfPeriod(row.period), reason })
    auditIn(tx, 'anular', 'depreciacion', id, { period: row.period, total: row.total, reason })
  })
  return getRun(ctx, id)
}
