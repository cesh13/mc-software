import { and, asc, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  addMoney, addMonths, FA_NAMESPACE, isZeroMoney, lastDayOfPeriod, monthsBetween, nextInstallments, periodLabel, startsBy,
  ZERO, type FaPreview, type FaPreviewLine, type FaProblem, type faPreviewInput,
} from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { faAssets as a, faDepreciationRuns as r } from '../schema.js'
import { settingsOf, type Ctx } from '../lib/context.js'
import { assetsQuery, type JoinedAsset } from './assets-read.js'
import { accountsById, costCentersById, type AccountRow, type CostCenterRow } from './common.js'
import { basisOf, postedByAsset, progressOf, serviceDateOf, type AssetRow } from './progress.js'

export const postsToGl = (ctx: Ctx) => settingsOf(ctx).get<boolean>(FA_NAMESPACE, 'postToGl')

// Legacy wording, kept so the entries read the same.
export const monthText = (period: string) => periodLabel(period).replace(' ', ' DEL ')
export const conceptOf = (period: string) => `DEPRECIACION ACUMULADA DEL MES DE ${monthText(period)}`

export function lastRun(ctx: Ctx) {
  return ctx.db.select().from(r).where(and(eq(r.empresaId, ctx.empresaId), eq(r.status, 'vigente'))).orderBy(desc(r.period)).get()
}

// One run per month, always after the last one: the amounts depend on what is accumulated.
function assertTurn(period: string, last: string | undefined): string[] {
  if (last === period) throw new RuleError(`La depreciación de ${periodLabel(period)} ya fue generada.`, 409, 'run_exists')
  if (last && last > period) {
    throw new RuleError(
      `Ya hay depreciación hasta ${periodLabel(last)}. Para generar ${periodLabel(period)} anule antes las posteriores.`, 409, 'run_out_of_order',
    )
  }
  const gap: string[] = []
  for (let m = last ? addMonths(last, 1) : period; m < period; m = addMonths(m, 1)) gap.push(m)
  return gap
}

// Retired assets stop with the month they were retired in, included or not by setting.
function inUse(x: AssetRow, period: string, withRetirementMonth: boolean): boolean {
  if (x.isActive || !x.retiredOn) return x.isActive
  const month = x.retiredOn.slice(0, 7)
  return withRetirementMonth ? month >= period : month > period
}

// Installments that should already be posted before `period` and are not.
function missedBefore(x: AssetRow, period: string, installments: number): number {
  const start = x.openingPeriod ? addMonths(x.openingPeriod, 1) : serviceDateOf(x).slice(0, 7)
  const due = Math.max(monthsBetween(start, period), 0) + x.openingInstallments
  return Math.max(Math.min(due, x.usefulLifeMonths ?? 0) - installments, 0)
}

function accountProblem(line: FaPreviewLine, label: string, acc: AccountRow | undefined, cc: CostCenterRow | undefined, needsCenter: boolean): FaProblem | null {
  const at = (message: string, code: string) => ({ assetId: line.assetId, code, message: `${line.assetCode}: ${message}` })
  if (!acc) return at(`no tiene ${label}.`, 'account_missing')
  if (!acc.isDetail || !acc.isActive) return at(`la ${label} ${acc.code} está inactiva o no es de detalle.`, 'account_invalid')
  if (!acc.requiresCostCenter) return null
  if (!needsCenter) return at(`la ${label} ${acc.code} exige centro de costo y la depreciación acumulada no lo lleva.`, 'cost_center_unsupported')
  return cc?.isActive ? null : at(`la ${label} ${acc.code} exige centro de costo y el activo no tiene uno vigente.`, 'cost_center_missing')
}

// What the run of a month would post. Preview and run share it, so they always agree.
export function planRun(ctx: Ctx, input: z.output<typeof faPreviewInput>): FaPreview {
  const { period } = input
  const date = input.date ?? lastDayOfPeriod(period)
  if (date.slice(0, 7) !== period) throw new RuleError('La fecha de la partida debe caer en el mes elegido.', 400, 'date_outside_period')
  const gap = assertTurn(period, lastRun(ctx)?.period)
  const posts = postsToGl(ctx)
  const withRetirementMonth = settingsOf(ctx).get<boolean>(FA_NAMESPACE, 'depreciateRetirementMonth')
  const catchUp = new Set(input.catchUp)
  const posted = postedByAsset(ctx)
  const accounts = accountsById(ctx)
  const centers = costCentersById(ctx)
  const problems: FaProblem[] = []
  const lines: FaPreviewLine[] = []

  const build = (j: JoinedAsset): FaPreviewLine | null => {
    const x = j.asset
    const prog = progressOf(x, posted.get(x.id))
    const missed = missedBefore(x, period, prog.installments)
    const amounts = nextInstallments(basisOf(x), prog, 1 + (catchUp.has(x.id) ? missed : 0))
    if (!amounts.length) return null
    const code = (id: string | null) => (id ? accounts.get(id)?.code ?? null : null)
    return {
      assetId: x.id, assetCode: x.code, assetName: x.name, categoryName: j.categoryName,
      amount: addMoney(...amounts), installments: amounts.length, installmentNo: prog.installments + amounts.length,
      lifeMonths: x.usefulLifeMonths, missed,
      expenseAccountId: x.expenseAccountId, expenseAccountCode: code(x.expenseAccountId),
      accumAccountId: x.accumAccountId, accumAccountCode: code(x.accumAccountId),
      costCenterId: x.costCenterId, costCenterCode: j.costCenterCode,
    }
  }

  for (const j of assetsQuery(ctx).where(eq(a.empresaId, ctx.empresaId)).orderBy(asc(a.code)).all()) {
    const x = j.asset
    if (!x.isDepreciable || !inUse(x, period, withRetirementMonth) || !startsBy(serviceDateOf(x), period)) continue
    if (x.openingPeriod && x.openingPeriod >= period) continue
    const line = build(j)
    if (!line) continue
    lines.push(line)
    if (!posts) continue
    const cc = line.costCenterId ? centers.get(line.costCenterId) : undefined
    const found = [
      accountProblem(line, 'cuenta de gasto', accounts.get(line.expenseAccountId ?? ''), cc, true),
      accountProblem(line, 'cuenta de depreciación acumulada', accounts.get(line.accumAccountId ?? ''), cc, false),
    ]
    problems.push(...found.filter((f): f is FaProblem => f !== null))
  }
  if (posts && !settingsOf(ctx).get<string | null>(FA_NAMESPACE, 'entryTypeId')) {
    problems.unshift({ assetId: null, code: 'entry_type_missing', message: 'Falta elegir el tipo de partida en Activo fijo › Configuración.' })
  }
  const total = lines.length ? addMoney(...lines.map((x) => x.amount)) : ZERO
  if (isZeroMoney(total)) problems.push({ assetId: null, code: 'nothing_to_post', message: `No hay activos por depreciar en ${periodLabel(period)}.` })
  return { period, date, concept: conceptOf(period), total, lines, problems, gap, posts }
}
