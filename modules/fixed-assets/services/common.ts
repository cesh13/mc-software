import { and, eq } from 'drizzle-orm'
import { RuleError } from '@accounting/shared/server'
import { coaAccountsRef as acc, glCostCentersRef as cc } from '../refs.js'
import type { Ctx } from '../lib/context.js'

export const notFound = (what: string) => new RuleError(`${what} no existe.`, 404, 'not_found')

export const duplicate = (what: string, code: string) =>
  new RuleError(`Ya existe ${what} con el código ${code}.`, 409, 'code_duplicate')

// Runs a write turning SQLite's UNIQUE violation into a friendly error.
export function uniqueCode(what: string, code: string, fn: () => void): void {
  try {
    fn()
  } catch (e) {
    if (e instanceof Error && /UNIQUE constraint failed/.test(e.message)) throw duplicate(what, code)
    throw e
  }
}

// Accounts kept by this module must be detail, active accounts of the empresa.
export function assertAccount(ctx: Ctx, accountId: string | null | undefined, label: string): void {
  if (!accountId) return
  const row = ctx.db.select().from(acc).where(and(eq(acc.id, accountId), eq(acc.empresaId, ctx.empresaId))).get()
  if (!row) throw new RuleError(`La ${label} no existe en el catálogo de esta empresa.`, 400, 'account_invalid')
  if (!row.isDetail) throw new RuleError(`La ${label} (${row.code}) no es de detalle.`, 400, 'account_invalid')
  if (!row.isActive) throw new RuleError(`La ${label} (${row.code}) está inactiva.`, 400, 'account_invalid')
}

export const ACCOUNT_FIELDS = [
  ['assetAccountId', 'cuenta del activo'],
  ['accumAccountId', 'cuenta de depreciación acumulada'],
  ['expenseAccountId', 'cuenta de gasto'],
  ['lossAccountId', 'cuenta de pérdida del activo'],
] as const

type AccountValues = Partial<Record<(typeof ACCOUNT_FIELDS)[number][0], string | null>>

// Only accounts that change are checked: an old account since deactivated must
// not block editing the name of an asset.
export function assertAccounts(ctx: Ctx, input: AccountValues, before?: AccountValues | null): void {
  for (const [key, label] of ACCOUNT_FIELDS) {
    if (input[key] && input[key] !== before?.[key]) assertAccount(ctx, input[key], label)
  }
}

export type AccountRow = typeof acc.$inferSelect

export function accountsById(ctx: Ctx): Map<string, AccountRow> {
  return new Map(ctx.db.select().from(acc).where(eq(acc.empresaId, ctx.empresaId)).all().map((r) => [r.id, r]))
}

export type CostCenterRow = typeof cc.$inferSelect

export function costCentersById(ctx: Ctx): Map<string, CostCenterRow> {
  return new Map(ctx.db.select().from(cc).where(eq(cc.empresaId, ctx.empresaId)).all().map((r) => [r.id, r]))
}
