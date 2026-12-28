import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { newId, type Db } from '@accounting/shared/server'
import { user } from '../db/schema-auth.js'

// A person signs in with a user name, an email, or either of the two.
// Better Auth needs an email on every row, so an account without one gets an
// address that can never exist (RFC 2606). Screens and lists show it as no email.
const NO_EMAIL = '@sin-correo.invalid'

export const placeholderEmail = () => `${newId()}${NO_EMAIL}`.toLowerCase()
export const realEmail = (email: string): string | null => (email.endsWith(NO_EMAIL) ? null : email)

// Without "@", so it is never taken for an email.
export const usernameInput = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,29}$/, 'El usuario lleva de 3 a 30 letras sin tilde, números, puntos o guiones, sin espacios.')

export const emailInput = z.string().trim().toLowerCase().email('El correo no es válido.').max(200)
  .refine((e) => realEmail(e) !== null, 'El correo no es válido.')

const blank = (v: unknown) => (typeof v === 'string' && !v.trim() ? undefined : v ?? undefined)
export const loginFields = {
  username: z.preprocess(blank, usernameInput.optional()),
  email: z.preprocess(blank, emailInput.optional()),
}
export const hasLogin = (v: { username?: string; email?: string }) => Boolean(v.username || v.email)
export const LOGIN_REQUIRED = { message: 'Escriba un usuario o un correo.', path: ['username'] }

// What was typed at sign-in, as the email Better Auth looks up. An unknown user
// name becomes an address nobody has: same answer and same time as a wrong password.
export function signInEmail(db: Db, typed: string): string {
  const login = typed.trim().toLowerCase()
  if (login.includes('@')) return login
  return db.select({ email: user.email }).from(user).where(eq(user.username, login)).get()?.email ?? placeholderEmail()
}
