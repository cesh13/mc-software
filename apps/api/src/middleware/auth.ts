import { createMiddleware } from 'hono/factory'
import { RuleError, type CurrentUser } from '@accounting/shared/server'
import { getAuth } from '../lib/auth.js'
import { realEmail } from '../lib/identity.js'

type SessionInfo = { user: CurrentUser; token: string; mustChangePassword: boolean }

// Current session from the Better Auth cookie, or null. Blocked users have none.
export async function currentSession(headers: Headers): Promise<SessionInfo | null> {
  const session = await getAuth().api.getSession({ headers })
  if (!session) return null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const u = session.user as any
  if (u.banned) return null
  return {
    user: { id: u.id, name: u.name, email: realEmail(u.email) ?? '', role: u.role ?? 'consulta' },
    token: session.session.token,
    mustChangePassword: Boolean(u.mustChangePassword),
  }
}

// Same, for everything but the account screen: a user whose password was set by
// someone else works only after choosing their own.
export async function sessionUser(headers: Headers): Promise<CurrentUser | null> {
  const s = await currentSession(headers)
  if (s?.mustChangePassword) {
    throw new RuleError('Debe cambiar su contraseña antes de continuar.', 403, 'password_change_required')
  }
  return s?.user ?? null
}

export const requireAuth = createMiddleware(async (c, next) => {
  const user = await sessionUser(c.req.raw.headers)
  if (!user) return c.json({ error: 'No autorizado.' }, 401)
  c.set('user', user)
  await next()
})

export const requireRole = (...roles: string[]) =>
  createMiddleware(async (c, next) => {
    const user = await sessionUser(c.req.raw.headers)
    if (!user) return c.json({ error: 'No autorizado.' }, 401)
    if (!roles.includes(user.role)) return c.json({ error: 'No tiene permiso para esta acción.' }, 403)
    c.set('user', user)
    await next()
  })
