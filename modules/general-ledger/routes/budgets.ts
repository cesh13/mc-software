import { Hono } from 'hono'
import { budgetCopyInput, budgetQuery, budgetRowInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { copyBudget } from '../services/budget-copy.js'
import { getBudget, saveBudgetRow } from '../services/budgets.js'

const router = new Hono<ModuleEnv>()

router.get('/budgets', requirePermission('gl.budget.view'), (c) =>
  c.json(getBudget(ctxOf(c), budgetQuery.parse(c.req.query()).period)),
)
router.put('/budgets/row', requirePermission('gl.budget.manage'), async (c) =>
  c.json(saveBudgetRow(ctxOf(c), budgetRowInput.parse(await c.req.json()))),
)
router.post('/budgets/copy', requirePermission('gl.budget.manage'), async (c) =>
  c.json(copyBudget(ctxOf(c), budgetCopyInput.parse(await c.req.json()))),
)

export default router
