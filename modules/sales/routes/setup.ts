import { Hono } from 'hono'
import { z } from 'zod'
import { isIsoDate, itemSaleInput, priceInput, priceListInput, SALE_TYPES, saleSeriesInput } from '@accounting/shared'
import { requirePermission, taxRatesAt, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf, localNow, receivablesOf, settingsOf } from '../lib/context.js'
import * as items from '../services/items.js'
import { listSeries, saveSeries, setSeriesActive } from '../services/series.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()
const view = requirePermission('sal.config.view')
const manage = requirePermission('sal.config.manage')
const pricing = requirePermission('sal.price.manage')
const inactive = (v: string | undefined) => v === '1'

router.get('/series', view, (c) => c.json(listSeries(ctxOf(c), inactive(c.req.query('inactive')))))
router.post('/series', manage, async (c) => c.json(saveSeries(ctxOf(c), saleSeriesInput.parse(await readJson(c))), 201))
router.patch('/series/:id', manage, async (c) => c.json(saveSeries(ctxOf(c), saleSeriesInput.parse(await readJson(c)), c.req.param('id'))))
router.post('/series/:id/deactivate', manage, (c) => c.json(setSeriesActive(ctxOf(c), c.req.param('id'), false)))
router.post('/series/:id/reactivate', manage, (c) => c.json(setSeriesActive(ctxOf(c), c.req.param('id'), true)))

router.get('/items', view, (c) => c.json(items.listItems(ctxOf(c))))
router.put('/items/:id', manage, async (c) => c.json(items.saveItem(ctxOf(c), c.req.param('id'), itemSaleInput.parse(await readJson(c)))))

const priceQuery = z.object({
  itemId: z.string().min(1), type: z.enum(SALE_TYPES), partyId: z.string().optional(), date: z.string().refine(isIsoDate, 'Fecha inválida.'),
})
// Price the capture grid proposes for a customer, and the last one charged to them.
router.get('/price', requirePermission('sal.document.create'), (c) => {
  const ctx = ctxOf(c)
  const q = priceQuery.parse(c.req.query())
  const partyId = q.partyId || null
  const listId = partyId ? receivablesOf(ctx)?.terms(partyId).priceListId ?? null : null
  return c.json(items.suggestPrice(ctx, { itemId: q.itemId, type: q.type, partyId, listId, at: q.date, vatRate: taxRatesAt(settingsOf(ctx), q.date).vatRate }))
})

router.get('/price-lists', view, (c) => c.json(items.listPriceLists(ctxOf(c), inactive(c.req.query('inactive')))))
router.post('/price-lists', pricing, async (c) => c.json(items.savePriceList(ctxOf(c), priceListInput.parse(await readJson(c))), 201))
router.patch('/price-lists/:id', pricing, async (c) =>
  c.json(items.savePriceList(ctxOf(c), priceListInput.parse(await readJson(c)), c.req.param('id'))))
router.post('/price-lists/:id/deactivate', pricing, (c) => c.json(items.setPriceListActive(ctxOf(c), c.req.param('id'), false)))
router.post('/price-lists/:id/reactivate', pricing, (c) => c.json(items.setPriceListActive(ctxOf(c), c.req.param('id'), true)))
router.get('/price-lists/:id/prices', view, (c) => c.json(items.pricesOf(ctxOf(c), c.req.param('id'), c.req.query('at') ?? localNow().date)))
router.put('/price-lists/:id/prices', pricing, async (c) => {
  items.setPrice(ctxOf(c), c.req.param('id'), priceInput.parse(await readJson(c)))
  return c.json({ ok: true })
})

export default router
