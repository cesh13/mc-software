import { Hono } from 'hono'
import { bankAtQuery, bankBookQuery, bankRangeQuery } from '@accounting/shared'
import { contextFor, requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { availabilityReport, balancesReport, bankBook, cashFlowReport } from '../services/reports.js'
import { unlinkedLines } from '../services/unlinked.js'

const ctxOf = contextFor('banking')
const view = requirePermission('bnk.report.view')

export default new Hono<ModuleEnv>()
  .get('/balances', view, (c) => c.json(balancesReport(ctxOf(c), bankAtQuery.parse(c.req.query()).at)))
  .get('/book', view, (c) => {
    const q = bankBookQuery.parse(c.req.query())
    return c.json(bankBook(ctxOf(c), q.accountId, q.from, q.to))
  })
  .get('/availability', view, (c) => {
    const q = bankRangeQuery.parse(c.req.query())
    return c.json(availabilityReport(ctxOf(c), q.from, q.to))
  })
  .get('/cash-flow', view, (c) => {
    const q = bankRangeQuery.parse(c.req.query())
    return c.json(cashFlowReport(ctxOf(c), q.from, q.to, q.accountId))
  })
  // Used to link movements too, not only as a report.
  .get('/unlinked', requirePermission('bnk.document.view'), (c) => {
    const q = bankBookQuery.parse(c.req.query())
    return c.json(unlinkedLines(ctxOf(c), q.accountId, q.from, q.to))
  })
