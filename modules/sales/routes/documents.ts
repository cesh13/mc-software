import { Hono } from 'hono'
import { creditNoteInput, debitNoteInput, saleInput, saleVoidInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { createSale, previewSale } from '../services/issue.js'
import { createCreditNote, createDebitNote } from '../services/notes.js'
import { getDocument, listDocuments, listQuery } from '../services/reads.js'
import { correctRejected, sendToHacienda, voidDocument } from '../services/void.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('sal.document.view'), (c) => c.json(listDocuments(ctxOf(c), listQuery.parse(c.req.query()))))
router.get('/:id', requirePermission('sal.document.view'), (c) => c.json(getDocument(ctxOf(c), c.req.param('id'))))

router.post('/preview', requirePermission('sal.document.create'), async (c) => {
  const { lines, totals } = previewSale(ctxOf(c), saleInput.parse(await readJson(c)))
  return c.json({ totals, lines: lines.map(({ item: _i, net: _n, ...l }) => l) })
})
router.post('/', requirePermission('sal.document.create'), async (c) => {
  const ctx = ctxOf(c)
  const id = createSale(ctx, saleInput.parse(await readJson(c)))
  await sendToHacienda(ctx, id)
  return c.json(getDocument(ctx, id), 201)
})
router.post('/credit-notes', requirePermission('sal.note.create'), async (c) => {
  const ctx = ctxOf(c)
  const id = createCreditNote(ctx, creditNoteInput.parse(await readJson(c)))
  await sendToHacienda(ctx, id)
  return c.json(getDocument(ctx, id), 201)
})
router.post('/debit-notes', requirePermission('sal.note.create'), async (c) => {
  const ctx = ctxOf(c)
  const id = createDebitNote(ctx, debitNoteInput.parse(await readJson(c)))
  await sendToHacienda(ctx, id)
  return c.json(getDocument(ctx, id), 201)
})
router.post('/:id/correct', requirePermission('sal.document.create'), async (c) => {
  const ctx = ctxOf(c)
  const id = c.req.param('id')
  correctRejected(ctx, id)
  await sendToHacienda(ctx, id)
  return c.json(getDocument(ctx, id))
})
router.post('/:id/void', requirePermission('sal.document.void'), async (c) => {
  const ctx = ctxOf(c)
  const id = c.req.param('id')
  voidDocument(ctx, id, saleVoidInput.parse(await readJson(c)))
  await sendToHacienda(ctx, id)
  return c.json(getDocument(ctx, id))
})

export default router
