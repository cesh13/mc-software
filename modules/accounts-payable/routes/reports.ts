import { Hono } from 'hono'
import { agingQuery, bankAtQuery, scheduleQuery, statementQuery } from '@accounting/shared'
import { contextFor, requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { today } from '../lib/today.js'
import { agingReport, controlReport, paymentSchedule, supplierStatement } from '../services/reports.js'

const ctxOf = contextFor('accounts-payable')
const view = requirePermission('ap.report.view')

export default new Hono<ModuleEnv>()
  .get('/aging', view, (c) => c.json(agingReport(ctxOf(c), agingQuery.parse(c.req.query()))))
  .get('/statement', view, (c) => {
    const q = statementQuery.parse(c.req.query())
    return c.json(supplierStatement(ctxOf(c), q.partyId, q.from, q.to))
  })
  .get('/schedule', view, (c) => {
    const q = scheduleQuery.parse(c.req.query())
    return c.json(paymentSchedule(ctxOf(c), today(), q.to, q.partyId))
  })
  .get('/control', view, (c) => c.json(controlReport(ctxOf(c), bankAtQuery.parse(c.req.query()).at)))
