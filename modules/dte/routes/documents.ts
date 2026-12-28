import { Hono } from 'hono'
import type { DteRef } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf, type Ctx } from '../lib/context.js'
import { reconcile, transmit } from '../services/delivery.js'
import { retryInvalidation, sendInvalidations } from '../services/invalidation.js'
import { getDocument, listDocuments, listQuery, numberGaps } from '../services/reads.js'

const router = new Hono<ModuleEnv>()

const refOf = (ctx: Ctx, id: string): DteRef => ({ source: 'ventas', sourceRef: getDocument(ctx, id).sourceRef })

router.get('/', requirePermission('dte.document.view'), (c) => c.json(listDocuments(ctxOf(c), listQuery.parse(c.req.query()))))
router.get('/gaps', requirePermission('dte.document.view'), (c) =>
  c.json(numberGaps(ctxOf(c), c.req.query('year') ?? new Date().toISOString().slice(0, 4))))
router.get('/:id', requirePermission('dte.document.view'), (c) => c.json(getDocument(ctxOf(c), c.req.param('id'))))

router.post('/:id/send', requirePermission('dte.document.retry'), async (c) => {
  const ctx = ctxOf(c)
  const id = c.req.param('id')
  const doc = getDocument(ctx, id)
  if (doc.state === 'invalidacion_pendiente') await sendInvalidations(ctx, id)
  else await transmit(ctx, refOf(ctx, id))
  return c.json(getDocument(ctx, id))
})
router.post('/:id/reconcile', requirePermission('dte.document.retry'), async (c) => {
  const ctx = ctxOf(c)
  await reconcile(ctx, refOf(ctx, c.req.param('id')))
  return c.json(getDocument(ctx, c.req.param('id')))
})
router.post('/:id/retry-invalidation', requirePermission('dte.document.retry'), async (c) => {
  const ctx = ctxOf(c)
  const id = c.req.param('id')
  getDocument(ctx, id)
  retryInvalidation(ctx, id)
  await sendInvalidations(ctx, id)
  return c.json(getDocument(ctx, id))
})

export default router
