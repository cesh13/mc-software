import { Hono } from 'hono'
import { z } from 'zod'
import { isIsoDate } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from './lib/context.js'
import documents from './routes/documents.js'
import periods from './routes/periods.js'
import setup from './routes/setup.js'
import { REPORT_GROUPS, salesReport } from './services/reports.js'

const router = new Hono<ModuleEnv>()
const date = z.string({ error: 'Indique la fecha.' }).refine(isIsoDate, 'Fecha inválida.')
const reportQuery = z.object({ from: date, to: date, group: z.enum(REPORT_GROUPS).default('documento') })
  .refine((v) => v.from <= v.to, 'La fecha inicial es posterior a la final.')

router.route('/documents', documents)
router.route('/periods', periods)
router.get('/reports/sales', requirePermission('sal.report.view'), (c) => {
  const q = reportQuery.parse(c.req.query())
  return c.json(salesReport(ctxOf(c), q.from, q.to, q.group))
})
router.route('/', setup)

export default router
