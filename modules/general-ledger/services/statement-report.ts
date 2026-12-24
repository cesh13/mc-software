import { RuleError } from '@accounting/shared/server'
import {
  addMonths, type StatementBasis, type StatementReport, type StatementTemplate, type statementReportQuery,
} from '@accounting/shared'
import type { z } from 'zod'
import { centsToMoney, percentOf, toCents } from '../lib/cents.js'
import type { Ctx } from '../lib/context.js'
import { Chart } from './accounts.js'
import { balanceOf, rolledBalances, type Sums } from './balances.js'
import { checkStatement } from './statement-check.js'
import { getTemplate } from './statement-templates.js'

type Query = z.output<typeof statementReportQuery>
type Range = { from: string; to: string }
const MAX_MONTHS = 24

function columnsOf(q: Query): Range[] {
  if (q.from > q.to) throw new RuleError('El período inicial es posterior al final.', 400, 'invalid_range')
  const whole = { from: q.from, to: q.to }
  if (q.view === 'total') return [whole]
  if (q.view === 'comparativo') {
    if (!q.baseFrom || !q.baseTo) throw new RuleError('Indique con qué período comparar.', 400, 'base_required')
    if (q.baseFrom > q.baseTo) throw new RuleError('El período inicial es posterior al final.', 400, 'invalid_range')
    return [whole, { from: q.baseFrom, to: q.baseTo }]
  }
  const months: Range[] = []
  for (let p = q.from; p <= q.to; p = addMonths(p, 1)) months.push({ from: p, to: p })
  if (months.length > MAX_MONTHS) throw new RuleError(`La vista mensual admite hasta ${MAX_MONTHS} meses.`, 400, 'range_too_long')
  return [...months, whole]
}

// Rolled-up sums of one column, read once per basis the template uses.
function sumsOf(ctx: Ctx, chart: Chart, r: Range): (basis: StatementBasis) => Map<string, Sums> {
  const cache = new Map<StatementBasis, Map<string, Sums>>()
  return (basis) => {
    const hit = cache.get(basis)
    if (hit) return hit
    const sums = basis === 'movimiento'
      // Without the annual closing entry, as the ordinary income statement.
      ? rolledBalances(ctx, chart, { from: r.from, to: r.to, excludeClosing: true })
      : rolledBalances(ctx, chart, { to: basis === 'saldo_final' ? r.to : addMonths(r.from, -1) })
    cache.set(basis, sums)
    return sums
  }
}

// amount × percent / 100, half away from zero.
function share(amount: bigint, percent: string): bigint {
  const raw = amount * toCents(percent)
  return raw < 0n ? -((-raw + 5000n) / 10000n) : (raw + 5000n) / 10000n
}

type Column = { lines: Map<string, bigint>; accounts: Map<string, bigint> }

function compute(chart: Chart, t: StatementTemplate, sums: (b: StatementBasis) => Map<string, Sums>): Column {
  const lines = new Map<string, bigint>()
  const accounts = new Map<string, bigint>()
  for (const line of t.lines) {
    if (line.kind === 'titulo') continue
    let amount = 0n
    if (line.kind === 'total') {
      for (const x of line.terms) amount += BigInt(x.sign) * (lines.get(x.key) ?? 0n)
    } else {
      for (const x of line.accounts) {
        const account = chart.byId.get(x.accountId)
        if (!account) continue
        const value = BigInt(x.sign) * share(balanceOf(account.type, sums(line.basis).get(x.accountId)), x.percent)
        accounts.set(`${line.key}|${x.accountId}`, value)
        amount += value
      }
    }
    lines.set(line.key, amount)
  }
  return { lines, accounts }
}

// Estado de resultados with a template: one column, one per month, or two ranges.
export function statementReport(ctx: Ctx, q: Query): StatementReport {
  const template = getTemplate(ctx, q.templateId)
  const chart = Chart.load(ctx)
  const columns = columnsOf(q)
  const values = columns.map((r) => compute(chart, template, sumsOf(ctx, chart, r)))
  // The control always looks at the whole range asked for.
  const whole = q.view === 'mensual' ? values.length - 1 : 0

  return {
    template: { id: template.id, name: template.name, kind: template.kind },
    columns,
    lines: template.lines.map((line) => {
      const head = { key: line.key, kind: line.kind, label: line.label }
      if (line.kind === 'titulo') return { ...head, amounts: [], percents: [], accounts: [] }
      const amounts = values.map((v) => v.lines.get(line.key)!)
      return {
        ...head,
        amounts: amounts.map(centsToMoney),
        percents: amounts.map((n, i) => (template.baseKey ? percentOf(n, values[i]!.lines.get(template.baseKey) ?? 0n) : null)),
        accounts: line.kind === 'cuentas'
          ? line.accounts.flatMap(({ accountId }) => {
              const a = chart.byId.get(accountId)
              if (!a) return []
              return [{
                accountId, code: a.code, name: a.name,
                amounts: values.map((v) => centsToMoney(v.accounts.get(`${line.key}|${accountId}`) ?? 0n)),
              }]
            })
          : [],
      }
    }),
    check: checkStatement(ctx, chart, template, columns[whole]!, values[whole]!.lines),
  }
}
