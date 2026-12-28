import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import { RuleError, newId, nowIso, type Db } from '@accounting/shared/server'
import { account, session, user } from '../db/schema-auth.js'

// 128 is Better Auth's own limit at sign-in.
export const newPassword = z.string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(128, 'La contraseña admite hasta 128 caracteres.')

const credential = (userId: string) => and(eq(account.userId, userId), eq(account.providerId, 'credential'))

export function passwordHash(db: Db, userId: string): string | null {
  return db.select({ password: account.password }).from(account).where(credential(userId)).get()?.password ?? null
}

// Stores the hash and signs the user out everywhere, except in `keepSession`.
export function setPassword(tx: Db, userId: string, hash: string, opts: { mustChange: boolean; keepSession?: string }): void {
  const now = nowIso()
  const row = tx.select({ id: account.id }).from(account).where(credential(userId)).get()
  if (row) tx.update(account).set({ password: hash, updatedAt: now }).where(eq(account.id, row.id)).run()
  else tx.insert(account).values({ id: newId(), accountId: userId, providerId: 'credential', userId, password: hash, createdAt: now, updatedAt: now }).run()
  const changed = tx.update(user).set({ mustChangePassword: opts.mustChange, updatedAt: now }).where(eq(user.id, userId)).run()
  if (!changed.changes) throw new RuleError('El usuario no existe.', 404, 'usuario_no_existe')
  tx.delete(session)
    .where(opts.keepSession ? and(eq(session.userId, userId), ne(session.token, opts.keepSession)) : eq(session.userId, userId))
    .run()
}
