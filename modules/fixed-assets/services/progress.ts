import { and, eq, lte, sql } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import {
  depreciableAmount, lastDayOfPeriod, toMoney, type DepreciationBasis, type DepreciationProgress, type Money,
} from '@accounting/shared'
import { faAssets, faDepreciationLines as l, faDepreciationRuns as r } from '../schema.js'
import type { Ctx } from '../lib/context.js'

export type AssetRow = typeof faAssets.$inferSelect

export type Progress = DepreciationProgress & { firstPeriod: string | null; lastPeriod: string | null }
type Posted = { cents: number; installments: number; first: string; last: string }

// Σ of the live runs per asset, optionally only those dated up to `at`.
export function postedByAsset(ctx: Ctx, at?: string): Map<string, Posted> {
  const conds = [eq(r.empresaId, ctx.empresaId), eq(r.status, 'vigente')]
  if (at) conds.push(lte(r.date, at))
  const rows = ctx.db.select({
    assetId: l.assetId,
    // Integer cents: exact in SQLite.
    cents: sql<number>`sum(cast(round(cast(${l.amount} as real) * 100) as integer))`,
    installments: sql<number>`sum(${l.installments})`,
    first: sql<string>`min(${r.period})`,
    last: sql<string>`max(${r.period})`,
  }).from(l).innerJoin(r, eq(r.id, l.runId)).where(and(...conds)).groupBy(l.assetId).all()
  return new Map(rows.map((x) => [x.assetId, x]))
}

// Opening balance plus posted lines (business-rules §6.3). Before the opening
// month is over its amount is unknown, so it does not count.
export function progressOf(a: AssetRow, posted: Posted | undefined, at?: string): Progress {
  const opening = !a.openingPeriod || !at || lastDayOfPeriod(a.openingPeriod) <= at
  return {
    accumulated: toMoney(new Decimal(posted?.cents ?? 0).div(100).plus(opening ? a.openingAccumulated : 0)),
    installments: (posted?.installments ?? 0) + (opening ? a.openingInstallments : 0),
    firstPeriod: posted?.first ?? null,
    lastPeriod: posted?.last ?? (opening ? a.openingPeriod : null),
  }
}

export function basisOf(a: AssetRow): DepreciationBasis {
  return {
    cost: a.acquisitionCost, salvage: a.salvageValue,
    lifeMonths: a.isDepreciable ? a.usefulLifeMonths ?? 0 : 0,
    anchorAccumulated: a.anchorAccumulated, anchorInstallments: a.anchorInstallments,
  }
}

export const serviceDateOf = (a: Pick<AssetRow, 'inServiceDate' | 'acquisitionDate'>) => a.inServiceDate ?? a.acquisitionDate

export function remainingOf(a: AssetRow, accumulated: Money): Money {
  if (!a.isDepreciable) return '0.00'
  return toMoney(Decimal.max(new Decimal(depreciableAmount(basisOf(a))).minus(accumulated), 0))
}
