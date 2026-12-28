import type { CostCenterBalanceRow, CostCenterBalances, costCenterBalancesQuery } from '@accounting/shared'
import type { z } from 'zod'
import { centsToMoney } from '../lib/cents.js'
import type { Ctx } from '../lib/context.js'
import { Chart, toReportAccount } from './accounts.js'
import { aggregate, balanceOf, rollUp, sectionTotal, type Sums } from './balances.js'
import { listCostCenters } from './cost-centers.js'

// "Saldos por C. de Costo": one column per center. Only lines with a center
// count, plus the lines without one on accounts that require it (old imported
// data), shown in their own column so that nothing goes missing.
export function costCenterBalances(ctx: Ctx, q: z.output<typeof costCenterBalancesQuery>): CostCenterBalances {
  const chart = Chart.load(ctx)
  const lines = aggregate(ctx, { to: q.period, ...(q.saldos === 'mensual' ? { from: q.period } : {}) }, true)
  const byCenter = new Map<string | null, ({ accountId: string } & Sums)[]>()
  for (const r of lines) {
    if (!r.costCenterId && !chart.byId.get(r.accountId)?.requiresCostCenter) continue
    const list = byCenter.get(r.costCenterId) ?? []
    list.push(r)
    byCenter.set(r.costCenterId, list)
  }

  const centers: CostCenterBalances['centers'] = listCostCenters(ctx, true)
    .filter((c) => byCenter.has(c.id))
    .map(({ id, code, name }) => ({ id, code, name }))
  if (byCenter.has(null)) centers.push({ id: null, code: '—', name: 'Sin centro de costo' })
  const sums = centers.map((c) => rollUp(chart, byCenter.get(c.id)!))

  const rows: CostCenterBalanceRow[] = []
  for (const a of chart.accounts) {
    if (!sums.some((s) => s.has(a.accountId))) continue
    const amounts = sums.map((s) => balanceOf(a.type, s.get(a.accountId)))
    if (amounts.every((n) => n === 0n)) continue
    rows.push({
      ...toReportAccount(a), amounts: amounts.map(centsToMoney), total: centsToMoney(amounts.reduce((x, y) => x + y, 0n)),
    })
  }
  const results = sums.map((s) => sectionTotal(chart, s, 'ingresos') - sectionTotal(chart, s, 'gastos'))
  return {
    period: q.period, saldos: q.saldos, centers, rows,
    results: results.map(centsToMoney), totalResult: centsToMoney(results.reduce((x, y) => x + y, 0n)),
  }
}
