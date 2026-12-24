import { Hono } from 'hono'
import { bankAtQuery, bankDocumentInput, bankDocumentQuery, changeNumberInput, linkDocumentInput, moduleVoidInput } from '@accounting/shared'
import { contextFor, readJson, requirePermission, settingsOf, type ModuleEnv } from '@accounting/shared/server'
import { payablesOf } from '../services/common.js'
import { voidDocument } from '../services/document-state.js'
import { getDocument, listDocuments } from '../services/documents-read.js'
import { changeNumber, createDocument, updateDocument } from '../services/documents-write.js'
import { linkDocument } from '../services/unlinked.js'

const ctxOf = contextFor('banking')
const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('bnk.document.view'), (c) => c.json(listDocuments(ctxOf(c), bankDocumentQuery.parse(c.req.query()))))

// Supplier documents that can be paid here; the payer needs no permission on payables.
router.get('/payables/:partyId', requirePermission('bnk.document.create'), (c) => {
  const payables = payablesOf(ctxOf(c))
  return c.json({ active: !!payables, documents: payables?.openDocuments(c.req.param('partyId')) ?? [] })
})

// Tax on financial operations in force on a day; the screen suggests the amount.
router.get('/liof', requirePermission('bnk.document.view'), (c) => {
  const { at } = bankAtQuery.parse(c.req.query())
  const get = (key: string) => settingsOf(ctxOf(c)).get<string>('banking', key, at)
  return c.json({ rate: get('liofRate'), threshold: get('liofThreshold') })
})

router.get('/:id', requirePermission('bnk.document.view'), (c) => c.json(getDocument(ctxOf(c), c.req.param('id'))))

router.post('/', requirePermission('bnk.document.create'), async (c) => {
  const ctx = ctxOf(c)
  return c.json(getDocument(ctx, createDocument(ctx, bankDocumentInput.parse(await readJson(c)))), 201)
})

router.post('/link', requirePermission('bnk.document.link'), async (c) => {
  const ctx = ctxOf(c)
  return c.json(getDocument(ctx, linkDocument(ctx, linkDocumentInput.parse(await readJson(c)))), 201)
})

router.put('/:id', requirePermission('bnk.document.edit'), async (c) => {
  const ctx = ctxOf(c)
  updateDocument(ctx, c.req.param('id'), bankDocumentInput.parse(await readJson(c)))
  return c.json(getDocument(ctx, c.req.param('id')))
})

router.post('/:id/number', requirePermission('bnk.document.renumber'), async (c) => {
  const ctx = ctxOf(c)
  changeNumber(ctx, c.req.param('id'), changeNumberInput.parse(await readJson(c)).number)
  return c.json(getDocument(ctx, c.req.param('id')))
})

router.post('/:id/void', requirePermission('bnk.document.void'), async (c) => {
  const ctx = ctxOf(c)
  const { reason, date } = moduleVoidInput.parse(await readJson(c))
  voidDocument(ctx, c.req.param('id'), reason, date)
  return c.json(getDocument(ctx, c.req.param('id')))
})

export default router
