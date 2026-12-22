import { Hono } from 'hono'
import { countInput, countLinesInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { approveCount } from '../services/counts-approve.js'
import { getCount, listCounts } from '../services/counts-read.js'
import { createCount, discardCount, saveCountLines } from '../services/counts-write.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('inv.count.view'), (c) => c.json(listCounts(ctxOf(c))))

router.get('/:id', requirePermission('inv.count.view'), (c) => c.json(getCount(ctxOf(c), c.req.param('id'))))

router.post('/', requirePermission('inv.count.capture'), async (c) => {
  const ctx = ctxOf(c)
  return c.json(getCount(ctx, createCount(ctx, countInput.parse(await readJson(c)))), 201)
})

router.put('/:id/lines', requirePermission('inv.count.capture'), async (c) => {
  const ctx = ctxOf(c)
  saveCountLines(ctx, c.req.param('id'), countLinesInput.parse(await readJson(c)))
  return c.json(getCount(ctx, c.req.param('id')))
})

router.post('/:id/approve', requirePermission('inv.count.approve'), (c) => {
  const ctx = ctxOf(c)
  approveCount(ctx, c.req.param('id'))
  return c.json(getCount(ctx, c.req.param('id')))
})

router.post('/:id/discard', requirePermission('inv.count.capture'), (c) => {
  const ctx = ctxOf(c)
  discardCount(ctx, c.req.param('id'))
  return c.json(getCount(ctx, c.req.param('id')))
})

export default router
