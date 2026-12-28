import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { contingencyInput, dteCredentialsInput, dteEstablishmentInput, DTE_TYPES } from '@accounting/shared'
import { requirePermission, RuleError, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { enterContingency, leaveContingency, listContingencies, reportContingencies, retryContingency } from '../services/contingency.js'
import { saveCredentials, setupStatus } from '../services/credentials.js'
import {
  controlNumbers, listEstablishments, saveEstablishment, setEstablishmentActive, setLastControlNumber,
} from '../services/establishments.js'

const router = new Hono<ModuleEnv>()

async function body(c: Context): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    throw new RuleError('El cuerpo de la solicitud no es JSON válido.', 400, 'invalid_json')
  }
}

const view = requirePermission('dte.settings.view')
const manage = requirePermission('dte.settings.manage')
const contingency = requirePermission('dte.contingency.enter')

router.get('/status', view, (c) => c.json(setupStatus(ctxOf(c))))
router.put('/credentials', manage, async (c) => {
  const ctx = ctxOf(c)
  saveCredentials(ctx, dteCredentialsInput.parse(await body(c)))
  return c.json(setupStatus(ctx))
})

router.get('/establishments', view, (c) => c.json(listEstablishments(ctxOf(c), c.req.query('inactive') === '1')))
router.post('/establishments', manage, async (c) => {
  const id = saveEstablishment(ctxOf(c), dteEstablishmentInput.parse(await body(c)))
  return c.json({ id }, 201)
})
router.patch('/establishments/:id', manage, async (c) => {
  const id = saveEstablishment(ctxOf(c), dteEstablishmentInput.parse(await body(c)), c.req.param('id'))
  return c.json({ id })
})
router.post('/establishments/:id/deactivate', manage, (c) => {
  setEstablishmentActive(ctxOf(c), c.req.param('id'), false)
  return c.json({ ok: true })
})
router.post('/establishments/:id/reactivate', manage, (c) => {
  setEstablishmentActive(ctxOf(c), c.req.param('id'), true)
  return c.json({ ok: true })
})
router.get('/establishments/:id/numbers', view, (c) => c.json(controlNumbers(ctxOf(c), c.req.param('id'))))
const floor = z.object({ type: z.enum(DTE_TYPES).nullish().transform((v) => v ?? null), last: z.number().int().min(0).max(999_999_999_999) })
router.put('/establishments/:id/numbers', manage, async (c) => {
  const ctx = ctxOf(c)
  const { type, last } = floor.parse(await body(c))
  setLastControlNumber(ctx, c.req.param('id'), type, last)
  return c.json(controlNumbers(ctx, c.req.param('id')))
})

router.get('/contingencies', view, (c) => c.json(listContingencies(ctxOf(c))))
router.post('/establishments/:id/contingency', contingency, async (c) =>
  c.json({ id: enterContingency(ctxOf(c), c.req.param('id'), contingencyInput.parse(await body(c))) }, 201))
router.post('/establishments/:id/contingency/leave', contingency, async (c) => {
  const ctx = ctxOf(c)
  const id = leaveContingency(ctx, c.req.param('id'))
  await reportContingencies(ctx, id)
  return c.json({ id })
})
router.post('/contingencies/:id/retry', contingency, async (c) => {
  const ctx = ctxOf(c)
  retryContingency(ctx, c.req.param('id'), contingencyInput.parse(await body(c)))
  await reportContingencies(ctx, c.req.param('id'))
  return c.json({ ok: true })
})

export default router
