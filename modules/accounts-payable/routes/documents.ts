import { Hono } from 'hono'
import { apDocumentInput, apDocumentQuery, bankAtQuery, moduleVoidInput } from '@accounting/shared'
import { contextFor, readJson, requirePermission, settingsOf, taxRatesAt, type ModuleEnv } from '@accounting/shared/server'
import { today } from '../lib/today.js'
import { getDocument, listDocuments } from '../services/documents-read.js'
import { createDocument, updateDocument, voidDocument } from '../services/documents-write.js'

const ctxOf = contextFor('accounts-payable')
const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('ap.document.view'), (c) => c.json(listDocuments(ctxOf(c), apDocumentQuery.parse(c.req.query()), today())))
// Rates in force on a day, for the screen to calculate with the same functions.
router.get('/tax-rates', requirePermission('ap.document.view'), (c) =>
  c.json(taxRatesAt(settingsOf(ctxOf(c)), bankAtQuery.parse(c.req.query()).at)))
router.get('/:id', requirePermission('ap.document.view'), (c) => c.json(getDocument(ctxOf(c), c.req.param('id'))))

router.post('/', requirePermission('ap.document.create'), async (c) => {
  const ctx = ctxOf(c)
  return c.json(getDocument(ctx, createDocument(ctx, apDocumentInput.parse(await readJson(c)))), 201)
})

router.put('/:id', requirePermission('ap.document.edit'), async (c) => {
  const ctx = ctxOf(c)
  updateDocument(ctx, c.req.param('id'), apDocumentInput.parse(await readJson(c)))
  return c.json(getDocument(ctx, c.req.param('id')))
})

router.post('/:id/void', requirePermission('ap.document.void'), async (c) => {
  const ctx = ctxOf(c)
  const { reason, date } = moduleVoidInput.parse(await readJson(c))
  voidDocument(ctx, c.req.param('id'), reason, date)
  return c.json(getDocument(ctx, c.req.param('id')))
})

export default router
