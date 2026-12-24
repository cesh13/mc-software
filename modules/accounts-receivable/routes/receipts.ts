import { Hono } from 'hono'
import { z } from 'zod'
import { depositInput, isIsoDate, reasonInput, receiptInput, RECEIPT_FORMS } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf, today } from '../lib/context.js'
import { receiptRow } from '../services/applications.js'
import { createDeposit, depositAccount, listDeposits, voidDeposit } from '../services/deposits.js'
import { createReceipt, getReceipt, listReceipts, rejectCheck, voidReceipt } from '../services/receipts.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()
const date = z.string().refine(isIsoDate, 'Fecha inválida.').optional()
const query = z.object({ from: date, to: date, partyId: z.string().optional(), form: z.enum(RECEIPT_FORMS).optional(), pendingDeposit: z.string().optional() })

router.get('/receipts', requirePermission('ar.receipt.view'), (c) => {
  const q = query.parse(c.req.query())
  return c.json(listReceipts(ctxOf(c), { ...q, pendingDeposit: q.pendingDeposit === '1' }))
})
router.get('/receipts/:id', requirePermission('ar.receipt.view'), (c) => c.json(getReceipt(ctxOf(c), c.req.param('id'))))
router.post('/receipts', requirePermission('ar.receipt.create'), async (c) => {
  const ctx = ctxOf(c)
  return c.json(getReceipt(ctx, createReceipt(ctx, receiptInput.parse(await readJson(c)))), 201)
})
router.post('/receipts/:id/void', requirePermission('ar.receipt.void'), async (c) => {
  const ctx = ctxOf(c)
  voidReceipt(ctx, c.req.param('id'), reasonInput.parse(await readJson(c)).reason)
  return c.json(getReceipt(ctx, c.req.param('id')))
})
router.post('/receipts/:id/reject', requirePermission('ar.receipt.void'), async (c) => {
  const ctx = ctxOf(c)
  const id = c.req.param('id')
  const input = reasonInput.parse(await readJson(c))
  const { depositId } = receiptRow(ctx, id)
  rejectCheck(ctx, id, input.date ?? today(), input.reason, depositId ? depositAccount(ctx, depositId) : null)
  return c.json(getReceipt(ctx, id))
})

router.get('/deposits', requirePermission('ar.receipt.view'), (c) => c.json(listDeposits(ctxOf(c), query.parse(c.req.query()))))
router.post('/deposits', requirePermission('ar.deposit.create'), async (c) =>
  c.json({ id: createDeposit(ctxOf(c), depositInput.parse(await readJson(c))) }, 201))
router.post('/deposits/:id/void', requirePermission('ar.deposit.void'), async (c) => {
  voidDeposit(ctxOf(c), c.req.param('id'), reasonInput.parse(await readJson(c)).reason)
  return c.json({ ok: true })
})

export default router
