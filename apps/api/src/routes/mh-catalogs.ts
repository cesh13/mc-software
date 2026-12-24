import { Hono } from 'hono'
import { isMhCatalog, mhCatalog } from '@accounting/shared/server'
import type { PlatformDeps } from '../middleware/module-context.js'

// Hacienda's code lists (activities, districts, countries…), for any signed-in user.
//   GET /api/mh-catalogs/:name
export function createMhCatalogsRoute(deps: PlatformDeps) {
  const route = new Hono()
  route.get('/:name', async (c) => {
    if (!(await deps.resolveUser(c.req.raw.headers))) return c.json({ error: 'No autorizado.' }, 401)
    const name = c.req.param('name')
    if (!isMhCatalog(name)) return c.json({ error: 'El catálogo no existe.', code: 'not_found' }, 404)
    return c.json(mhCatalog(name))
  })
  return route
}
