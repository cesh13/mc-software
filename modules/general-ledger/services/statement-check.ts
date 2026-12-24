import type { StatementReport, StatementTemplate } from '@accounting/shared'
import { centsToMoney, toCents } from '../lib/cents.js'
import type { Ctx } from '../lib/context.js'
import type { Chart } from './accounts.js'
import { aggregate, balanceOf, sectionTotal, rollUp } from './balances.js'

const FULL = 10000n // 100.00 %

// How much of each account reaches the last total, in hundredths of a percent.
// Income should arrive once in full (+100 %) and expenses once in full (−100 %).
function weights(chart: Chart, t: StatementTemplate, lastKey: string): Map<string, bigint> {
  const lineWeight = new Map<string, bigint>([[lastKey, 1n]])
  const out = new Map<string, bigint>()
  for (const line of [...t.lines].reverse()) {
    const w = lineWeight.get(line.key) ?? 0n
    if (w === 0n || line.kind === 'titulo') continue
    if (line.kind === 'total') {
      for (const x of line.terms) lineWeight.set(x.key, (lineWeight.get(x.key) ?? 0n) + w * BigInt(x.sign))
      continue
    }
    if (line.basis !== 'movimiento') continue
    for (const x of line.accounts) {
      const top = chart.byId.get(x.accountId)
      if (!top) continue
      for (const id of chart.subtree(x.accountId)) out.set(id, (out.get(id) ?? 0n) + w * BigInt(x.sign) * toCents(x.percent))
    }
  }
  return out
}

// Compares the template with the books: its last total against ingresos −
// gastos, and which income or expense accounts explain a difference.
export function checkStatement(
  ctx: Ctx, chart: Chart, t: StatementTemplate, range: { from: string; to: string }, lines: Map<string, bigint>,
): StatementReport['check'] {
  const lastKey = [...t.lines].reverse().find((l) => l.kind === 'total')!.key
  const moved = aggregate(ctx, { ...range, excludeClosing: true })
  const sums = rollUp(chart, moved)
  const ledger = sectionTotal(chart, sums, 'ingresos') - sectionTotal(chart, sums, 'gastos')
  const result = lines.get(lastKey) ?? 0n
  const weight = weights(chart, t, lastKey)

  const accounts: StatementReport['check']['accounts'] = []
  for (const row of moved) {
    const a = chart.byId.get(row.accountId)
    if (!a || (a.type !== 'ingresos' && a.type !== 'gastos')) continue
    const amount = balanceOf(a.type, row)
    const w = weight.get(a.accountId) ?? 0n
    const got = a.type === 'ingresos' ? w : -w
    if (amount === 0n || got === FULL) continue
    const issue = got === 0n ? 'falta' : got < 0n ? 'signo' : got > FULL ? 'repetida' : 'parcial'
    accounts.push({ code: a.code, name: a.name, amount: centsToMoney(amount), issue })
  }
  accounts.sort((x, y) => (x.code < y.code ? -1 : 1))
  return { result: centsToMoney(result), ledgerResult: centsToMoney(ledger), difference: centsToMoney(result - ledger), accounts }
}
