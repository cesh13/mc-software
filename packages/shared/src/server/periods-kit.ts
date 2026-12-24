import { Hono } from 'hono'
import { isPeriod } from '../period.js'
import { periodsQuery, reopenPeriodInput } from '../gl.js'
import type { PeriodArea } from '../periods.js'
import { requirePermission, RuleError, type ModuleEnv } from './index.js'
import { contextFor, inTx, periodsOf } from './module-kit.js'

function periodParam(value: string): string {
  if (!isPeriod(value)) throw new RuleError('Período inválido (AAAA-MM).', 400, 'invalid_period')
  return value
}

// Month close of a module: the twelve months of a year, close and reopen.
// Needs `<permission>.view`, `.close` and `.reopen`.
export function periodsRouter(module: string, area: PeriodArea, permission: string) {
  const ctxOf = contextFor(module)
  return new Hono<ModuleEnv>()
    .get('/', requirePermission(`${permission}.view`), (c) => {
      const { year } = periodsQuery.parse(c.req.query())
      const rows = new Map(periodsOf(ctxOf(c)).list(area, year).map((r) => [r.period, r]))
      return c.json(Array.from({ length: 12 }, (_, k) => {
        const period = `${year}-${String(k + 1).padStart(2, '0')}`
        const r = rows.get(period)
        return { period, status: r?.status ?? 'open', closedAt: r?.closedAt ?? null, closedBy: r?.closedBy ?? null }
      }))
    })
    .post('/:period/close', requirePermission(`${permission}.close`), (c) =>
      c.json(inTx(ctxOf(c), (tx) => periodsOf(tx).close(periodParam(c.req.param('period')), area))))
    .post('/:period/reopen', requirePermission(`${permission}.reopen`), async (c) => {
      const { reason } = reopenPeriodInput.parse(await c.req.json().catch(() => ({})))
      return c.json(inTx(ctxOf(c), (tx) => periodsOf(tx).reopen(periodParam(c.req.param('period')), area, reason)))
    })
}
