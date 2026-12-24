import { Hono } from 'hono'
import { z } from 'zod'
import { applyInput, isIsoDate, manualDocumentInput, reasonInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { applyExisting, liveApplications, releaseOne } from '../services/applications.js'
import { createManual, listDocuments, voidManual } from '../services/documents.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()
const query = z.object({
  partyId: z.string().optional(), at: z.string().refine(isIsoDate, 'Fecha inválida.').optional(), all: z.string().optional(),
})

router.get('/', requirePermission('ar.document.view'), (c) => {
  const q = query.parse(c.req.query())
  return c.json(listDocuments(ctxOf(c), { ...q, all: q.all === '1' }))
})
router.post('/', requirePermission('ar.document.create'), async (c) =>
  c.json({ id: createManual(ctxOf(c), manualDocumentInput.parse(await readJson(c))) }, 201))
router.post('/:id/void', requirePermission('ar.document.void'), async (c) => {
  voidManual(ctxOf(c), c.req.param('id'), reasonInput.parse(await readJson(c)).reason)
  return c.json({ ok: true })
})

router.get('/:id/applications', requirePermission('ar.document.view'), (c) => c.json(liveApplications(ctxOf(c), { documentId: c.req.param('id') })))
router.post('/apply', requirePermission('ar.receipt.create'), async (c) => {
  applyExisting(ctxOf(c), applyInput.parse(await readJson(c)))
  return c.json({ ok: true })
})
router.post('/applications/:id/release', requirePermission('ar.receipt.void'), (c) => {
  releaseOne(ctxOf(c), c.req.param('id'))
  return c.json({ ok: true })
})

export default router
