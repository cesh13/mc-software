import { Hono } from 'hono'
import { can } from '@accounting/shared'
import type { CurrentUser } from '@accounting/shared/server'
import type { BackupService } from '../lib/backup/service.js'
import { loadOverrides } from '../lib/permissions.js'
import type { PlatformDeps } from '../middleware/module-context.js'

type Env = { Variables: { user: CurrentUser } }

// Backups of the whole installation (docs/sistema/respaldos.md). Requires core.backup.manage.
//   GET  /api/backups               settings, folder and copies
//   POST /api/backups               make one now
//   PUT  /api/backups/settings
//   POST /api/backups/:id/restore   the server restarts with that copy
export function createBackupsRoute(deps: PlatformDeps, backup: BackupService) {
  const route = new Hono<Env>()

  route.use('*', async (c, next) => {
    const me = await deps.resolveUser(c.req.raw.headers)
    if (!me) return c.json({ error: 'No autorizado.' }, 401)
    if (!can(me.role, 'core.backup.manage', { overrides: loadOverrides(deps.db(), me.id, null) })) {
      return c.json({ error: 'No tiene permiso para esta acción.', code: 'forbidden' }, 403)
    }
    c.set('user', me)
    await next()
  })

  route.get('/', (c) => c.json(backup.status()))
  route.post('/', async (c) => c.json(await backup.create('manual', c.get('user')), 201))
  route.put('/settings', async (c) => c.json(backup.saveSettings(await c.req.json(), c.get('user'))))
  route.post('/:id/restore', async (c) => {
    await backup.restore(c.req.param('id'), c.get('user'))
    return c.json({ restarting: true }, 202)
  })

  return route
}
