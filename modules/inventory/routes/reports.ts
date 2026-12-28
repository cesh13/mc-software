import { Hono } from 'hono'
import { expiryQuery, kardexQuery, movementSummaryQuery, stockAlertQuery, stockQuery, valuationQuery } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { kardexReport, redactKardex } from '../services/kardex.js'
import { movementSummary } from '../services/movement-summary.js'
import { expiryReport, stockAlerts } from '../services/stock-alerts.js'
import { stockReport, valuationReport } from '../services/reports.js'

const router = new Hono<ModuleEnv>()

router.get('/stock', requirePermission('inv.report.view'), (c) =>
  c.json(stockReport(ctxOf(c), stockQuery.parse(c.req.query()))))

router.get('/kardex', requirePermission('inv.report.view'), (c) => {
  const ctx = ctxOf(c)
  const k = kardexReport(ctx, kardexQuery.parse(c.req.query()))
  return c.json(ctx.can('inv.cost.view') ? k : redactKardex(k))
})

router.get('/movement-summary', requirePermission('inv.report.view'), (c) =>
  c.json(movementSummary(ctxOf(c), movementSummaryQuery.parse(c.req.query()))))

router.get('/alerts', requirePermission('inv.report.view'), (c) =>
  c.json(stockAlerts(ctxOf(c), stockAlertQuery.parse(c.req.query()))))

router.get('/expiry', requirePermission('inv.report.view'), (c) =>
  c.json(expiryReport(ctxOf(c), expiryQuery.parse(c.req.query()))))

router.get('/valuation', requirePermission('inv.cost.view'), (c) =>
  c.json(valuationReport(ctxOf(c), valuationQuery.parse(c.req.query()))))

export default router
