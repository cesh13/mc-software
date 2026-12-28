import { Hono } from 'hono'
import type { ModuleEnv } from '@accounting/shared/server'
import assets from './routes/assets.js'
import { categoriesRouter, custodiansRouter, locationsRouter } from './routes/catalogs.js'
import reports from './routes/reports.js'
import runs from './routes/runs.js'

// Mounted by the platform at /api/fixed-assets.
const router = new Hono<ModuleEnv>()

router.route('/categories', categoriesRouter)
router.route('/locations', locationsRouter)
router.route('/custodians', custodiansRouter)
router.route('/assets', assets)
router.route('/runs', runs)
router.route('/reports', reports)

export default router
