import { and, asc, eq } from 'drizzle-orm'
import {
  addMoney, addMonths, nextInstallments, subMoney, type FaSchedule, type FaScheduleRow,
} from '@accounting/shared'
import { faDepreciationLines as l, faDepreciationRuns as r } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { assetRow, getAsset } from './assets-read.js'
import { basisOf, postedByAsset, progressOf, serviceDateOf } from './progress.js'

// Legacy "Ver Depre" plus what is still to come: posted lines, then the projection
// of one installment per month until the asset is fully depreciated.
export function assetSchedule(ctx: Ctx, id: string): FaSchedule {
  const row = assetRow(ctx, id)
  const lines = ctx.db.select({
    period: r.period, amount: l.amount, installmentNo: l.installmentNo, entryLabel: r.entryLabel,
  }).from(l).innerJoin(r, eq(r.id, l.runId))
    .where(and(eq(l.assetId, id), eq(r.empresaId, ctx.empresaId), eq(r.status, 'vigente'))).orderBy(asc(r.period)).all()
  const rows: FaScheduleRow[] = []
  let accumulated = row.openingAccumulated
  const push = (x: Omit<FaScheduleRow, 'accumulated' | 'bookValue'>) => {
    accumulated = addMoney(accumulated, x.amount)
    rows.push({ ...x, accumulated, bookValue: subMoney(row.acquisitionCost, accumulated) })
  }
  for (const x of lines) push({ ...x, posted: true })
  if (row.isActive) {
    const prog = progressOf(row, postedByAsset(ctx).get(id))
    let period = prog.lastPeriod ? addMonths(prog.lastPeriod, 1) : serviceDateOf(row).slice(0, 7)
    let n = prog.installments
    for (const amount of nextInstallments(basisOf(row), prog, row.usefulLifeMonths ?? 0)) {
      push({ period, amount, posted: false, installmentNo: ++n, entryLabel: null })
      period = addMonths(period, 1)
    }
  }
  return { asset: getAsset(ctx, id), rows }
}
