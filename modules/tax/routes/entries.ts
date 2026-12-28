import { Hono } from 'hono'
import { z } from 'zod'
import { dteImportInput, taxClassifyInput, taxEntryInput, taxImportInput, taxListQuery, taxRatesAtQuery, taxReassignInput, taxVoidInput } from '@accounting/shared'
import { requirePermission, taxRatesAt, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf, partiesOf, settingsOf } from '../lib/context.js'
import { importDtes, readDte } from '../services/dte-import.js'
import { getEntry, lastClassification, listEntries } from '../services/entries-read.js'
import { classify, createManual, updateManual, voidManual } from '../services/entries-write.js'
import { reassignParty } from '../services/reassign.js'
import { importSheet } from '../services/sheet-import.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('tax.entry.view'), (c) => c.json(listEntries(ctxOf(c), taxListQuery.parse(c.req.query()))))

// Rates in force on a date, the size of the third party, and how this supplier
// was classified last time.
router.get('/suggest', requirePermission('tax.entry.view'), (c) => {
  const q = taxRatesAtQuery.parse(c.req.query())
  const ctx = ctxOf(c)
  const party = q.partyId ? partiesOf(ctx)?.get(ctx.db, q.partyId) : null
  return c.json({
    rates: taxRatesAt(settingsOf(ctx), q.date), partyIsLarge: party?.isLargeTaxpayer ?? false,
    classification: q.partyId ? lastClassification(ctx, q.partyId) : null,
  })
})

router.get('/:id', requirePermission('tax.entry.view'), (c) => c.json(getEntry(ctxOf(c), c.req.param('id'))))

router.post('/', requirePermission('tax.entry.create'), async (c) => {
  const ctx = ctxOf(c)
  return c.json(getEntry(ctx, createManual(ctx, taxEntryInput.parse(await readJson(c)))), 201)
})

router.put('/:id', requirePermission('tax.entry.update'), async (c) => {
  const ctx = ctxOf(c)
  updateManual(ctx, c.req.param('id'), taxEntryInput.parse(await readJson(c)))
  return c.json(getEntry(ctx, c.req.param('id')))
})

router.post('/classify', requirePermission('tax.entry.update'), async (c) => {
  const { ids, ...values } = taxClassifyInput.parse(await readJson(c))
  return c.json({ changed: classify(ctxOf(c), ids, values) })
})

router.post('/reassign', requirePermission('tax.entry.reassign'), async (c) =>
  c.json(reassignParty(ctxOf(c), taxReassignInput.parse(await readJson(c)))))

const readInput = z.object({ period: dteImportInput.shape.period, document: z.unknown() })
// Reads one DTE to fill the capture screen; saves nothing.
router.post('/read-dte', requirePermission('tax.entry.create'), async (c) => {
  const { period, document } = readInput.parse(await readJson(c))
  return c.json(readDte(ctxOf(c), document, period))
})

router.post('/import-dte', requirePermission('tax.entry.create'), async (c) =>
  c.json(importDtes(ctxOf(c), dteImportInput.parse(await readJson(c)))))

router.post('/import-rows', requirePermission('tax.entry.create'), async (c) =>
  c.json(importSheet(ctxOf(c), taxImportInput.parse(await readJson(c)))))

router.post('/:id/void', requirePermission('tax.entry.void'), async (c) => {
  const ctx = ctxOf(c)
  const { kind, reason } = taxVoidInput.parse(await readJson(c))
  voidManual(ctx, c.req.param('id'), kind, reason)
  return c.json(getEntry(ctx, c.req.param('id')))
})

export default router
