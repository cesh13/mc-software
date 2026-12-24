import { Hono } from 'hono'
import type { z } from 'zod'
import { faCategoryInput, faCustodianInput, faLocationInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { categories, custodians, locations } from '../services/catalogs.js'
import { readJson } from './body.js'

type Crud = typeof categories | typeof locations | typeof custodians

// GET / · GET /:id · POST / · PATCH /:id · POST /:id/deactivate · POST /:id/reactivate
function crudRouter(svc: Crud, schema: z.ZodObject) {
  const r = new Hono<ModuleEnv>()
  r.get('/', requirePermission('fa.config.view'), (c) => c.json(svc.list(ctxOf(c), c.req.query('inactive') === '1')))
  r.get('/:id', requirePermission('fa.config.view'), (c) => c.json(svc.get(ctxOf(c), c.req.param('id'))))
  r.post('/', requirePermission('fa.config.manage'), async (c) =>
    c.json(svc.create(ctxOf(c), schema.parse(await readJson(c)) as never), 201))
  r.patch('/:id', requirePermission('fa.config.manage'), async (c) =>
    c.json(svc.update(ctxOf(c), c.req.param('id'), schema.partial().parse(await readJson(c)) as never)))
  r.post('/:id/deactivate', requirePermission('fa.config.manage'), (c) => c.json(svc.setActive(ctxOf(c), c.req.param('id'), false)))
  r.post('/:id/reactivate', requirePermission('fa.config.manage'), (c) => c.json(svc.setActive(ctxOf(c), c.req.param('id'), true)))
  return r
}

export const categoriesRouter = crudRouter(categories, faCategoryInput)
export const locationsRouter = crudRouter(locations, faLocationInput)
export const custodiansRouter = crudRouter(custodians, faCustodianInput)
