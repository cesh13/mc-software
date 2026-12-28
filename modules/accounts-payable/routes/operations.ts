import { Hono } from 'hono'
import { manualPaymentInput, moduleVoidInput, provisionInput, quedanInput } from '@accounting/shared'
import { contextFor, readJson, requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { createManualPayment, voidManualPayment } from '../services/payments.js'
import { createProvision, listProvisions, voidProvision } from '../services/provisions.js'
import { createQuedan, getQuedan, listQuedans, voidQuedan } from '../services/quedans.js'

const ctxOf = contextFor('accounts-payable')

export const provisions = new Hono<ModuleEnv>()
  .get('/', requirePermission('ap.document.view'), (c) => c.json(listProvisions(ctxOf(c))))
  .post('/', requirePermission('ap.provision.create'), async (c) =>
    c.json({ ids: createProvision(ctxOf(c), provisionInput.parse(await readJson(c))) }, 201))
  .post('/:id/void', requirePermission('ap.provision.void'), async (c) => {
    const { reason, date } = moduleVoidInput.parse(await readJson(c))
    voidProvision(ctxOf(c), c.req.param('id'), reason, date)
    return c.json({ ok: true })
  })

export const payments = new Hono<ModuleEnv>()
  .post('/', requirePermission('ap.payment.create'), async (c) =>
    c.json({ id: createManualPayment(ctxOf(c), manualPaymentInput.parse(await readJson(c))) }, 201))
  .post('/:id/void', requirePermission('ap.payment.void'), async (c) => {
    const { reason, date } = moduleVoidInput.parse(await readJson(c))
    voidManualPayment(ctxOf(c), c.req.param('id'), reason, date)
    return c.json({ ok: true })
  })

export const quedans = new Hono<ModuleEnv>()
  .get('/', requirePermission('ap.document.view'), (c) => c.json(listQuedans(ctxOf(c))))
  .get('/:id', requirePermission('ap.document.view'), (c) => c.json(getQuedan(ctxOf(c), c.req.param('id'))))
  .post('/', requirePermission('ap.quedan.create'), async (c) => {
    const ctx = ctxOf(c)
    return c.json(getQuedan(ctx, createQuedan(ctx, quedanInput.parse(await readJson(c)))), 201)
  })
  .post('/:id/void', requirePermission('ap.quedan.void'), async (c) => {
    voidQuedan(ctxOf(c), c.req.param('id'), moduleVoidInput.parse(await readJson(c)).reason)
    return c.json(getQuedan(ctxOf(c), c.req.param('id')))
  })
