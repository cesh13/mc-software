import type { Context } from 'hono'
import { and, eq } from 'drizzle-orm'
import type { PartiesLookup } from '@accounting/shared'
import {
  hasPermission, RuleError, type Db, type Dte, type LedgerPosting, type ModuleEnv, type PeriodsService, type Receivables,
  type SequencesService, type ServiceContext, type ServiceRegistry, type SettingsService, type Stock, type TaxBooks,
} from '@accounting/shared/server'
import { coaAccountsRef as acc } from '../refs.js'

export const MODULE = 'sales'
export const SOURCE = 'ventas' as const
export type Ctx = ServiceContext & { services: ServiceRegistry; can: (permission: string) => boolean }

export function ctxOf(c: Context<ModuleEnv>): Ctx {
  return {
    db: c.get('db'), empresaId: c.get('empresaId'), userId: c.get('user').id, role: c.get('user').role,
    audit: c.get('audit'), services: c.get('services'), can: (p) => hasPermission(c, p),
  }
}

export const settingsOf = (ctx: Ctx) => ctx.services.require<SettingsService>('settings', ctx)
export const periodsOf = (ctx: Ctx) => ctx.services.require<PeriodsService>('periods', ctx)
export const sequencesOf = (ctx: Ctx) => ctx.services.require<SequencesService>('sequences', ctx)
export const ledgerOf = (ctx: Ctx) => ctx.services.require<LedgerPosting>('ledger', ctx)
export const stockOf = (ctx: Ctx) => ctx.services.require<Stock>('stock', ctx)
export const partiesOf = (ctx: Ctx) => ctx.services.require<PartiesLookup<Db>>('parties', ctx)
// Null when the module is off for the empresa.
export const receivablesOf = (ctx: Ctx) => ctx.services.get<Receivables>('receivables', ctx)
export const dteOf = (ctx: Ctx) => ctx.services.get<Dte>('dte', ctx)
export const taxBooksOf = (ctx: Ctx) => ctx.services.get<TaxBooks>('taxBooks', ctx)

export const setting = <T>(ctx: Ctx, key: string): T => settingsOf(ctx).get<T>(MODULE, key)
export const fail = (message: string, code: string, status: 400 | 404 | 409 = 409) => new RuleError(message, status, code)

export function required(ctx: Ctx, key: string, label: string): string {
  const id = setting<string | null>(ctx, key)
  if (!id) throw fail(`Falta elegir ${label} (Facturación › Configuración).`, 'setting_missing')
  return id
}

export function assertAccount(ctx: Ctx, id: string | null): void {
  if (!id) return
  const a = ctx.db.select().from(acc).where(and(eq(acc.id, id), eq(acc.empresaId, ctx.empresaId))).get()
  if (!a || !a.isDetail || !a.isActive) throw fail('La cuenta contable no existe, no es de detalle o está inactiva.', 'account_invalid', 400)
}

export function inTx<T>(ctx: Ctx, fn: (tx: Ctx) => T): T {
  return ctx.db.transaction((tx) => fn({ ...ctx, db: tx as unknown as Db }))
}
export function auditIn(ctx: Ctx, action: string, entity: string, entityId: string, detail?: unknown) {
  ctx.audit({ module: MODULE, action, entity, entityId, detail }, ctx.db)
}

// El Salvador: UTC−6 all year.
export function localNow() {
  const iso = new Date(Date.now() - 6 * 3600_000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}
