import { Hono } from 'hono'
import {
  SALARY_PERMISSION, conceptAccountInput, conceptInput, departmentInput, paramInput, positionInput,
} from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import type { z } from 'zod'
import { auditIn, ctxOf, inTx } from '../lib/context.js'
import { departments, positions } from '../services/catalogs.js'
import {
  createConcept, listConceptAccounts, listConcepts, loadStartingConcepts, saveConceptAccount, setConceptActive, updateConcept,
} from '../services/concepts.js'
import { confirmParam, listParams, loadDefaultParams, saveParam } from '../services/params.js'
import { parsePatch, readJson } from './body.js'

const VIEW = requirePermission('pay.config.view')
const MANAGE = requirePermission('pay.config.manage')
export const SALARIES = requirePermission(SALARY_PERMISSION)

function crudRouter(svc: typeof departments | typeof positions, schema: z.ZodObject) {
  const r = new Hono<ModuleEnv>()
  r.get('/', VIEW, (c) => c.json(svc.list(ctxOf(c), c.req.query('inactive') === '1')))
  r.post('/', MANAGE, async (c) => c.json(svc.create(ctxOf(c), schema.parse(await readJson(c)) as never), 201))
  r.patch('/:id', MANAGE, async (c) => c.json(svc.update(ctxOf(c), c.req.param('id'), parsePatch(schema, await readJson(c)) as never)))
  r.post('/:id/deactivate', MANAGE, (c) => c.json(svc.setActive(ctxOf(c), c.req.param('id'), false)))
  r.post('/:id/reactivate', MANAGE, (c) => c.json(svc.setActive(ctxOf(c), c.req.param('id'), true)))
  return r
}
export const departmentsRouter = crudRouter(departments, departmentInput)
export const positionsRouter = crudRouter(positions, positionInput)

export const conceptsRouter = new Hono<ModuleEnv>()
conceptsRouter.get('/', VIEW, (c) => c.json(listConcepts(ctxOf(c), c.req.query('inactive') === '1')))
conceptsRouter.get('/accounts', VIEW, (c) => c.json(listConceptAccounts(ctxOf(c))))
conceptsRouter.put('/accounts', MANAGE, async (c) => c.json(saveConceptAccount(ctxOf(c), conceptAccountInput.parse(await readJson(c)))))
conceptsRouter.post('/', MANAGE, async (c) => c.json(createConcept(ctxOf(c), conceptInput.parse(await readJson(c))), 201))
conceptsRouter.patch('/:id', MANAGE, async (c) =>
  c.json(updateConcept(ctxOf(c), c.req.param('id'), parsePatch(conceptInput, await readJson(c)))))
conceptsRouter.post('/:id/deactivate', MANAGE, (c) => c.json(setConceptActive(ctxOf(c), c.req.param('id'), false)))
conceptsRouter.post('/:id/reactivate', MANAGE, (c) => c.json(setConceptActive(ctxOf(c), c.req.param('id'), true)))

export const paramsRouter = new Hono<ModuleEnv>()
paramsRouter.get('/', VIEW, (c) => c.json(listParams(ctxOf(c))))
paramsRouter.put('/', MANAGE, async (c) => c.json(saveParam(ctxOf(c), paramInput.parse(await readJson(c)))))
// First use: concepts and legal values that ship with the program. Safe to repeat.
paramsRouter.post('/defaults', MANAGE, (c) => {
  const ctx = ctxOf(c)
  return c.json(inTx(ctx, (tx) => {
    const added = { concepts: loadStartingConcepts(tx), params: loadDefaultParams(tx) }
    auditIn(tx, 'cargar_valores_iniciales', 'parametro', tx.empresaId, added)
    return added
  }))
})
paramsRouter.post('/:id/confirm', MANAGE, (c) => c.json(confirmParam(ctxOf(c), c.req.param('id'), true)))
paramsRouter.post('/:id/unconfirm', MANAGE, (c) => c.json(confirmParam(ctxOf(c), c.req.param('id'), false)))
