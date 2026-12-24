import { Hono } from 'hono'
import { z } from 'zod'
import { isIsoDate } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf, partiesOf, fail } from '../lib/context.js'
import { aging, dueDocuments, largeCash, statement } from '../services/reports.js'

const router = new Hono<ModuleEnv>()
const date = z.string({ error: 'Indique la fecha.' }).refine(isIsoDate, 'Fecha inválida.')
const range = z.object({ from: date, to: date }).refine((v) => v.from <= v.to, 'La fecha inicial es posterior a la final.')
const view = requirePermission('ar.report.view')

router.get('/statement', view, (c) => {
  const ctx = ctxOf(c)
  const { from, to } = range.parse(c.req.query())
  const partyId = c.req.query('partyId') ?? ''
  if (!partiesOf(ctx).get(ctx.db, partyId)) throw fail('El cliente no existe.', 'not_found', 404)
  return c.json(statement(ctx, partyId, from, to))
})
router.get('/aging', view, (c) => {
  const q = z.object({ at: date, base: z.enum(['fecha', 'vencimiento']).default('fecha') }).parse(c.req.query())
  return c.json(aging(ctxOf(c), q.at, q.base))
})
router.get('/due', view, (c) => {
  const q = z.object({ at: date, to: date }).parse(c.req.query())
  return c.json(dueDocuments(ctxOf(c), q.at, q.to))
})
router.get('/large-cash', view, (c) => {
  const { from, to } = range.parse(c.req.query())
  return c.json(largeCash(ctxOf(c), from, to))
})

export default router
