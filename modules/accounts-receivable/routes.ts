import { Hono } from 'hono'
import type { ModuleEnv } from '@accounting/shared/server'
import documents from './routes/documents.js'
import receipts from './routes/receipts.js'
import reports from './routes/reports.js'
import setup from './routes/setup.js'

// Mounted by the platform at /api/accounts-receivable.
const router = new Hono<ModuleEnv>()
router.route('/documents', documents)
router.route('/reports', reports)
router.route('/', receipts)
router.route('/', setup)
export default router
