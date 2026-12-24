import { Hono } from 'hono'
import { faPreviewInput, faRunInput, faVoidRunInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { planRun } from '../services/run-plan.js'
import { createRun, getRun, listRuns, voidRun } from '../services/runs.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('fa.run.view'), (c) => c.json(listRuns(ctxOf(c))))
router.get('/:id', requirePermission('fa.run.view'), (c) => c.json(getRun(ctxOf(c), c.req.param('id'))))
// Computes without writing.
router.post('/preview', requirePermission('fa.run.view'), async (c) => c.json(planRun(ctxOf(c), faPreviewInput.parse(await readJson(c)))))
router.post('/', requirePermission('fa.run.create'), async (c) => c.json(createRun(ctxOf(c), faRunInput.parse(await readJson(c))), 201))
router.post('/:id/void', requirePermission('fa.run.void'), async (c) =>
  c.json(voidRun(ctxOf(c), c.req.param('id'), faVoidRunInput.parse(await readJson(c)).reason)))

export default router
