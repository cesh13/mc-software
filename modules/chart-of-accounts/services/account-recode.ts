import { eq } from 'drizzle-orm'
import type { z } from 'zod'
import { ACCOUNT_CODE_MAX, type Account, type recodeAccountInput } from '@accounting/shared'
import { nowIso, RuleError, type Db } from '@accounting/shared/server'
import { coaAccounts } from '../schema.js'
import type { Audit } from './account-commands.js'
import { accountNotFound, getAccount } from './accounts.js'
import { childrenIndex, loadRows, subtree } from './tree.js'

// "Cambiar número a una cuenta". Every module refers to accounts by id, so the
// movements, budgets and settings follow the account; only the code changes
// (also in reports of closed months). The parent stays the same.
export function recodeAccount(
  db: Db, empresaId: string, audit: Audit, id: string, input: z.output<typeof recodeAccountInput>,
): Account {
  db.transaction((raw) => {
    const tx = raw as unknown as Db
    const rows = loadRows(tx, empresaId)
    const account = rows.find((r) => r.id === id)
    if (!account) accountNotFound()
    if (account.code === input.code) {
      throw new RuleError('La cuenta ya tiene ese código.', 409, 'code_unchanged')
    }
    const targets = input.includeChildren
      ? subtree(account, childrenIndex(rows)).filter((r) => r.code.startsWith(account.code))
      : [account]
    const changes = targets.map((r) => ({ id: r.id, from: r.code, to: input.code + r.code.slice(account.code.length) }))

    const moving = new Set(changes.map((c) => c.id))
    const kept = new Set(rows.filter((r) => !moving.has(r.id)).map((r) => r.code))
    for (const c of changes) {
      if (c.to.length > ACCOUNT_CODE_MAX) {
        throw new RuleError(`La cuenta ${c.from} quedaría como ${c.to}, con más de ${ACCOUNT_CODE_MAX} caracteres.`, 400, 'code_too_long')
      }
      if (kept.has(c.to)) throw new RuleError(`Ya existe la cuenta ${c.to}.`, 409, 'code_duplicate')
    }
    const now = nowIso()
    // Two steps: a new code may be the old code of another account in the set.
    for (const c of changes) tx.update(coaAccounts).set({ code: `~${c.id}` }).where(eq(coaAccounts.id, c.id)).run()
    for (const c of changes) tx.update(coaAccounts).set({ code: c.to, updatedAt: now }).where(eq(coaAccounts.id, c.id)).run()
    for (const c of changes) {
      audit({
        module: 'chart-of-accounts', action: 'cambiar_codigo', entity: 'cuenta', entityId: c.id,
        detail: { from: c.from, to: c.to, reason: input.reason, ...(c.id === id ? { accounts: changes.length } : { with: input.code }) },
      }, tx)
    }
  })
  return getAccount(db, empresaId, id)
}
