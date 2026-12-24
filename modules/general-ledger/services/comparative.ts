import { RuleError } from '@accounting/shared/server'
import {
  trialBalanceQuery, type ComparativeAmounts, type ComparativeReport, type ComparativeSection, type ReportAccount,
  type comparativeQuery,
} from '@accounting/shared'
import type { z } from 'zod'
import { centsToMoney, percentOf, toCents } from '../lib/cents.js'
import type { Ctx } from '../lib/context.js'
import { fiscalYearOf } from './fiscal-years.js'
import { balanceSheet, incomeStatement } from './statements.js'
import { trialBalance } from './trial-balance.js'

type Query = z.output<typeof comparativeQuery>
type Row = ReportAccount & { balance: string }

// Comparative statements run the ordinary report once per side and join the
// rows, so each column is by construction the same as the single report.

export function compare(current: string, base: string): ComparativeAmounts {
  const a = toCents(current)
  const b = toCents(base)
  return { current, base, change: centsToMoney(a - b), changePct: percentOf(a - b, b) }
}

function join(current: Row[], base: Row[]): ComparativeSection['rows'] {
  const a = new Map(current.map((r) => [r.accountId, r]))
  const b = new Map(base.map((r) => [r.accountId, r]))
  return [...new Map([...base, ...current].map((r) => [r.accountId, r])).values()]
    .sort((x, y) => (x.code < y.code ? -1 : x.code > y.code ? 1 : 0))
    .map(({ accountId, code, name, type, level, parentId, isDetail }) => ({
      accountId, code, name, type, level, parentId, isDetail,
      ...compare(a.get(accountId)?.balance ?? '0.00', b.get(accountId)?.balance ?? '0.00'),
    }))
}

type Side = { rows: Row[]; total: string }
const section = (title: string, a: Side, b: Side): ComparativeSection =>
  ({ title, rows: join(a.rows, b.rows), total: compare(a.total, b.total) })

function trial(ctx: Ctx, q: Query): Pick<ComparativeReport, 'sections' | 'summary'> {
  const side = (period: string) =>
    trialBalance(ctx, trialBalanceQuery.parse({ period, onlyWithMovement: 'true', costCenterId: q.costCenterId })).rows
  return { sections: [{ title: 'Cuenta', rows: join(side(q.period), side(q.basePeriod)), total: null }], summary: [] }
}

function sheet(ctx: Ctx, q: Query): Pick<ComparativeReport, 'sections' | 'summary'> {
  const a = balanceSheet(ctx, q.period, q.saldos)
  const b = balanceSheet(ctx, q.basePeriod, q.saldos)
  const right = (s: typeof a) =>
    centsToMoney([s.pasivo.total, s.capital.total, s.currentYearResult, s.priorYearsResult].reduce((n, v) => n + toCents(v), 0n))
  const sections = [section('Activo', a.activo, b.activo), section('Pasivo', a.pasivo, b.pasivo), section('Capital', a.capital, b.capital)]
  // Orden and contra stay apart, outside the equation (REPORTE S15).
  if (a.orden.rows.length || b.orden.rows.length) sections.push(section('Cuentas de orden', a.orden, b.orden))
  if (a.contra.rows.length || b.contra.rows.length) sections.push(section('Cuentas contra', a.contra, b.contra))
  return {
    sections,
    summary: [
      { label: 'Total activo', ...compare(a.activo.total, b.activo.total) },
      { label: 'Resultado de ejercicios anteriores', ...compare(a.priorYearsResult, b.priorYearsResult) },
      { label: 'Resultado del ejercicio', ...compare(a.currentYearResult, b.currentYearResult) },
      { label: 'Total pasivo + capital + resultados', ...compare(right(a), right(b)) },
    ],
  }
}

export function comparative(ctx: Ctx, q: Query): ComparativeReport {
  if (q.report !== 'resultados') {
    return {
      report: q.report, current: { from: null, to: q.period }, base: { from: null, to: q.basePeriod },
      ...(q.report === 'general' ? sheet(ctx, q) : trial(ctx, q)),
    }
  }
  if (q.costCenterId) throw new RuleError('El centro de costo solo aplica al balance de comprobación.', 400, 'cost_center_not_allowed')
  const from = q.from ?? fiscalYearOf(ctx, q.period).startPeriod
  const baseFrom = q.baseFrom ?? fiscalYearOf(ctx, q.basePeriod).startPeriod
  const a = incomeStatement(ctx, from, q.period)
  const b = incomeStatement(ctx, baseFrom, q.basePeriod)
  return {
    report: q.report,
    current: { from, to: q.period },
    base: { from: baseFrom, to: q.basePeriod },
    sections: [section('Ingresos', a.ingresos, b.ingresos), section('Gastos', a.gastos, b.gastos)],
    summary: [{ label: 'Utilidad o pérdida del período', ...compare(a.netResult, b.netResult) }],
  }
}
