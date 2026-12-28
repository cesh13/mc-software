import { Hono } from 'hono'
import { z } from 'zod'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { RuleError, type CurrentUser } from '@accounting/shared/server'
import { writeAudit } from '../lib/audit.js'
import { newPassword, passwordHash, setPassword } from '../lib/passwords.js'
import type { PlatformDeps } from '../middleware/module-context.js'

const changeInput = z.object({
  currentPassword: z.string().min(1, 'Escriba su contraseña actual.').max(500),
  newPassword,
})

export type ResolveSession = (headers: Headers) => Promise<{ user: CurrentUser; token: string } | null>

// The signed-in user's own account. Reachable while a password change is pending.
//   POST /api/account/password   { currentPassword, newPassword }
export function createAccountRoute(deps: Pick<PlatformDeps, 'db'>, opts: { resolveSession: ResolveSession }) {
  const route = new Hono()

  route.post('/password', async (c) => {
    const current = await opts.resolveSession(c.req.raw.headers)
    if (!current) return c.json({ error: 'No autorizado.' }, 401)
    const { user, token } = current
    const input = changeInput.parse(await c.req.json())
    const db = deps.db()
    const hash = passwordHash(db, user.id)
    if (!hash || !(await verifyPassword({ hash, password: input.currentPassword }))) {
      throw new RuleError('La contraseña actual no es correcta.', 400, 'contrasena_incorrecta')
    }
    if (input.newPassword === input.currentPassword) {
      throw new RuleError('La contraseña nueva debe ser distinta de la actual.', 400, 'contrasena_igual')
    }
    const next = await hashPassword(input.newPassword)
    db.transaction((tx) => {
      setPassword(tx, user.id, next, { mustChange: false, keepSession: token })
      writeAudit(tx, { userId: user.id, empresaId: null }, {
        module: 'core', action: 'cambiar-contrasena', entity: 'usuario', entityId: user.id,
      })
    })
    return c.json({ ok: true })
  })

  return route
}
