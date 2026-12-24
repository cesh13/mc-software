import { Hono } from 'hono'
import type { ModuleEnv } from '@accounting/shared/server'
import { conceptsRouter, departmentsRouter, paramsRouter, positionsRouter } from './routes/config.js'
import { absencesRouter, employeesRouter, recurringRouter, vacationsRouter } from './routes/employees.js'
import { reportsRouter, runsRouter } from './routes/runs.js'

// Mounted by the platform at /api/payroll.
const router = new Hono<ModuleEnv>()

router.route('/departments', departmentsRouter)
router.route('/positions', positionsRouter)
router.route('/concepts', conceptsRouter)
router.route('/params', paramsRouter)
router.route('/employees', employeesRouter)
router.route('/absences', absencesRouter)
router.route('/vacations', vacationsRouter)
router.route('/recurring', recurringRouter)
router.route('/runs', runsRouter)
router.route('/reports', reportsRouter)

export default router
