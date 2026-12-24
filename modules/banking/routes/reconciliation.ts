import { Hono } from 'hono'
import { reconciliationInput, reconciliationQuery, reopenPeriodInput } from '@accounting/shared'
import { contextFor, readJson, requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { closeReconciliation, getReconciliation, reopenReconciliation, saveReconciliation } from '../services/reconciliation.js'

const ctxOf = contextFor('banking')
const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('bnk.reconciliation.view'), (c) => {
  const q = reconciliationQuery.parse(c.req.query())
  return c.json(getReconciliation(ctxOf(c), q.accountId, q.period))
})

router.put('/', requirePermission('bnk.reconciliation.edit'), async (c) => {
  const input = reconciliationInput.parse(await readJson(c))
  saveReconciliation(ctxOf(c), input)
  return c.json(getReconciliation(ctxOf(c), input.accountId, input.period))
})

router.post('/close', requirePermission('bnk.reconciliation.close'), async (c) => {
  const q = reconciliationQuery.parse(await readJson(c))
  closeReconciliation(ctxOf(c), q.accountId, q.period)
  return c.json(getReconciliation(ctxOf(c), q.accountId, q.period))
})

router.post('/reopen', requirePermission('bnk.reconciliation.close'), async (c) => {
  const body = await readJson(c)
  const q = reconciliationQuery.parse(body)
  reopenReconciliation(ctxOf(c), q.accountId, q.period, reopenPeriodInput.parse(body).reason)
  return c.json(getReconciliation(ctxOf(c), q.accountId, q.period))
})

export default router
