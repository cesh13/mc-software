import { Hono } from 'hono'
import { statementTemplateInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { deactivateTemplate, listTemplates, saveTemplate } from '../services/statement-templates.js'

const router = new Hono<ModuleEnv>()

router.get('/statement-templates', requirePermission('gl.report.view'), (c) => c.json(listTemplates(ctxOf(c))))
router.post('/statement-templates', requirePermission('gl.statement.manage'), async (c) =>
  c.json(saveTemplate(ctxOf(c), null, statementTemplateInput.parse(await c.req.json())), 201),
)
router.put('/statement-templates/:id', requirePermission('gl.statement.manage'), async (c) =>
  c.json(saveTemplate(ctxOf(c), c.req.param('id'), statementTemplateInput.parse(await c.req.json()))),
)
router.post('/statement-templates/:id/deactivate', requirePermission('gl.statement.manage'), (c) => {
  deactivateTemplate(ctxOf(c), c.req.param('id'))
  return c.json({ ok: true })
})

export default router
