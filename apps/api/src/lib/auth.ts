import { betterAuth } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import * as schema from '../db/schema.js'
import type { Db } from '@accounting/shared/server'
import { signInEmail } from './identity.js'

function createAuth(db: Db) {
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3001',
    emailAndPassword: { enabled: true },
    // The sign-in form sends a user name or an email in the same field.
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email' || typeof ctx.body?.email !== 'string') return
        return { context: { body: { ...ctx.body, email: signInEmail(db, ctx.body.email) } } }
      }),
    },
    session: {
      expiresIn: 8 * 60 * 60,  // 8 hours
      updateAge: 60 * 60,       // refresh if older than 1 hour
      cookieCache: { enabled: false },
    },
    // LAN app: clients connect from any IP/hostname on the network, so we
    // echo back whatever Origin the browser sends as a trusted origin.
    // Better Auth's CSRF guard validates Origin against this list; without
    // it, requests from localhost:3000 (dev) or any LAN IP are rejected (403).
    // NOTE: Better Auth also calls this during init with no request (undefined),
    // so we must guard with optional chaining.
    trustedOrigins: async (request?: Request) => {
      const origin = request?.headers?.get('origin') ?? ''
      return origin ? [origin] : []
    },
    // Expose role + banned fields in session so requireRole middleware can read them
    user: {
      additionalFields: {
        username: { type: 'string', required: false },
        role: { type: 'string', defaultValue: 'member', input: false },
        banned: { type: 'boolean', defaultValue: false, input: false },
        banReason: { type: 'string', required: false, input: false },
        banExpires: { type: 'string', required: false, input: false },
        mustChangePassword: { type: 'boolean', defaultValue: false, input: false },
      },
    },
  })
}

// The only Better Auth endpoints reachable over HTTP. Accounts and passwords go
// through /api/users and /api/account, which check permissions and audit.
export const PUBLIC_AUTH_PATHS: ReadonlySet<string> = new Set([
  '/api/auth/sign-in/email', '/api/auth/sign-out', '/api/auth/get-session',
])

type AuthInstance = ReturnType<typeof createAuth>

let _auth: AuthInstance | null = null

export function initAuth(db: Db): AuthInstance {
  _auth = createAuth(db)
  return _auth
}

export function getAuth(): AuthInstance {
  if (!_auth) throw new Error('Auth not initialized')
  return _auth
}
