import { Hono } from 'hono'
import { faDepreciationQuery, faReconciliationQuery, faRegisterQuery } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { reconciliation } from '../services/reconciliation.js'
import { depreciationReport, registerReport } from '../services/reports.js'

const router = new Hono<ModuleEnv>()

router.get('/register', requirePermission('fa.report.view'), (c) => c.json(registerReport(ctxOf(c), faRegisterQuery.parse(c.req.query()))))
router.get('/depreciation', requirePermission('fa.report.view'), (c) =>
  c.json(depreciationReport(ctxOf(c), faDepreciationQuery.parse(c.req.query()))))
router.get('/reconciliation', requirePermission('fa.report.view'), (c) =>
  c.json(reconciliation(ctxOf(c), faReconciliationQuery.parse(c.req.query()).at)))

export default router
