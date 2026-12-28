import { Hono } from 'hono'
import { z } from 'zod'
import { RUN_TYPES, isPeriod, noveltyInput, payExportInput, payRunInput, payRunReason } from '@accounting/shared'
import { requirePermission, RuleError, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { calculateRun } from '../services/calculate.js'
import { closeRun, reopenRun } from '../services/close.js'
import { generateExport } from '../services/exports/index.js'
import { addNovelty, removeNovelty } from '../services/novelties.js'
import { postRun, previewEntry } from '../services/posting.js'
import { legalSummary } from '../services/reports.js'
import { createRun, voidRun } from '../services/run-store.js'
import { getRun, listRuns } from '../services/runs-read.js'
import { readJson } from './body.js'
import { SALARIES } from './config.js'

const VIEW = requirePermission('pay.run.view')
const CAPTURE = requirePermission('pay.run.capture')
const POST = requirePermission('pay.run.post')

export const runsRouter = new Hono<ModuleEnv>()
const listQuery = z.object({ type: z.enum(RUN_TYPES).optional(), year: z.string().regex(/^\d{4}$/).optional() })

runsRouter.get('/', VIEW, (c) => c.json(listRuns(ctxOf(c), listQuery.parse(c.req.query()))))
runsRouter.get('/:id', VIEW, (c) => c.json(getRun(ctxOf(c), c.req.param('id'))))
runsRouter.post('/', CAPTURE, async (c) => {
  const ctx = ctxOf(c)
  return c.json(getRun(ctx, createRun(ctx, payRunInput.parse(await readJson(c)))), 201)
})
runsRouter.post('/:id/novelties', CAPTURE, async (c) => {
  const ctx = ctxOf(c)
  addNovelty(ctx, c.req.param('id'), noveltyInput.parse(await readJson(c)))
  return c.json(getRun(ctx, c.req.param('id')), 201)
})
runsRouter.post('/:id/novelties/:noveltyId/void', CAPTURE, (c) => {
  const ctx = ctxOf(c)
  removeNovelty(ctx, c.req.param('id'), c.req.param('noveltyId'))
  return c.json(getRun(ctx, c.req.param('id')))
})
runsRouter.post('/:id/calculate', CAPTURE, (c) => {
  const ctx = ctxOf(c)
  calculateRun(ctx, c.req.param('id'))
  return c.json(getRun(ctx, c.req.param('id')))
})
runsRouter.post('/:id/close', requirePermission('pay.run.close'), (c) => {
  const ctx = ctxOf(c)
  closeRun(ctx, c.req.param('id'))
  return c.json(getRun(ctx, c.req.param('id')))
})
runsRouter.post('/:id/reopen', requirePermission('pay.run.reopen'), async (c) => {
  const ctx = ctxOf(c)
  reopenRun(ctx, c.req.param('id'), payRunReason.parse(await readJson(c)).reason)
  return c.json(getRun(ctx, c.req.param('id')))
})
runsRouter.post('/:id/void', requirePermission('pay.run.void'), async (c) => {
  const ctx = ctxOf(c)
  voidRun(ctx, c.req.param('id'), payRunReason.parse(await readJson(c)).reason)
  return c.json(getRun(ctx, c.req.param('id')))
})
// The entry shows payroll totals, so seeing it takes the salary permission.
runsRouter.get('/:id/entry', POST, SALARIES, (c) => c.json(previewEntry(ctxOf(c), c.req.param('id'))))
runsRouter.post('/:id/post', POST, SALARIES, (c) => {
  const ctx = ctxOf(c)
  postRun(ctx, c.req.param('id'))
  return c.json(getRun(ctx, c.req.param('id')))
})

export const reportsRouter = new Hono<ModuleEnv>()
reportsRouter.get('/legal', requirePermission('pay.report.view'), SALARIES, (c) => {
  const { from, to } = c.req.query()
  if (!isPeriod(from) || !isPeriod(to) || to < from) throw new RuleError('Período inválido.', 400, 'invalid_period')
  return c.json(legalSummary(ctxOf(c), from, to))
})
reportsRouter.post('/files', requirePermission('pay.export.run'), SALARIES, async (c) =>
  c.json(generateExport(ctxOf(c), payExportInput.parse(await readJson(c)))))
