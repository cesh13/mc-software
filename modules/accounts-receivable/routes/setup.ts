import { Hono } from 'hono'
import { customerTermsInput, salespersonInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { partyBalance } from '../services/balances.js'
import { listSalespeople, saveSalesperson, saveTerms, setSalespersonActive, termsOf } from '../services/terms.js'
import { readJson } from './body.js'
import periods from './periods.js'

const router = new Hono<ModuleEnv>()
const view = requirePermission('ar.terms.view')
const manage = requirePermission('ar.terms.manage')

router.get('/customers/:id/terms', view, (c) => {
  const ctx = ctxOf(c)
  const id = c.req.param('id')
  return c.json({ ...termsOf(ctx, id), balance: partyBalance(ctx, id) })
})
router.put('/customers/:id/terms', manage, async (c) =>
  c.json(saveTerms(ctxOf(c), c.req.param('id'), customerTermsInput.parse(await readJson(c)))))

router.get('/salespeople', view, (c) => c.json(listSalespeople(ctxOf(c), c.req.query('inactive') === '1')))
router.post('/salespeople', manage, async (c) => c.json(saveSalesperson(ctxOf(c), salespersonInput.parse(await readJson(c))), 201))
router.patch('/salespeople/:id', manage, async (c) =>
  c.json(saveSalesperson(ctxOf(c), salespersonInput.parse(await readJson(c)), c.req.param('id'))))
router.post('/salespeople/:id/deactivate', manage, (c) => c.json(setSalespersonActive(ctxOf(c), c.req.param('id'), false)))
router.post('/salespeople/:id/reactivate', manage, (c) => c.json(setSalespersonActive(ctxOf(c), c.req.param('id'), true)))

router.route('/periods', periods)

export default router
