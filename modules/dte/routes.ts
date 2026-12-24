import { Hono } from 'hono'
import type { ModuleEnv } from '@accounting/shared/server'
import documents from './routes/documents.js'
import setup from './routes/setup.js'

// Mounted by the platform at /api/dte.
const router = new Hono<ModuleEnv>()
router.route('/documents', documents)
router.route('/', setup)
export default router
