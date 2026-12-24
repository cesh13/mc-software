import type { Context } from 'hono'
import type { PartiesLookup } from '@accounting/shared'
import {
  hasPermission, RuleError, type Db, type LedgerPosting, type ModuleEnv, type PeriodsService, type SequencesService,
  type ServiceContext, type ServiceRegistry, type SettingsService,
} from '@accounting/shared/server'
import { and, eq } from 'drizzle-orm'
import { coaAccountsRef as acc } from '../refs.js'

export const MODULE = 'accounts-receivable'
export const SOURCE = 'cxc' as const
export type Ctx = ServiceContext & { services: ServiceRegistry }

export function ctxOf(c: Context<ModuleEnv>): Ctx {
  return {
    db: c.get('db'), empresaId: c.get('empresaId'), userId: c.get('user').id, role: c.get('user').role,
    audit: c.get('audit'), services: c.get('services'), can: (p) => hasPermission(c, p),
  }
}
export function fromService(s: ServiceContext): Ctx {
  if (!s.services) throw new Error('receivables: the service context has no registry')
  return { ...s, services: s.services }
}

export const settingsOf = (ctx: Ctx) => ctx.services.require<SettingsService>('settings', ctx)
export const periodsOf = (ctx: Ctx) => ctx.services.require<PeriodsService>('periods', ctx)
export const ledgerOf = (ctx: Ctx) => ctx.services.require<LedgerPosting>('ledger', ctx)
export const partiesOf = (ctx: Ctx) => ctx.services.require<PartiesLookup<Db>>('parties', ctx)

export function inTx<T>(ctx: Ctx, fn: (tx: Ctx) => T): T {
  return ctx.db.transaction((tx) => fn({ ...ctx, db: tx as unknown as Db }))
}
export function auditIn(ctx: Ctx, action: string, entity: string, entityId: string, detail?: unknown) {
  ctx.audit({ module: MODULE, action, entity, entityId, detail }, ctx.db)
}

export function nextNumber(ctx: Ctx, key: string): string {
  const seq = ctx.services.require<SequencesService>('sequences', ctx)
  if (!seq.peek('ar', key)) seq.define({ scope: 'ar', key, nextValue: 1, width: 6 })
  return seq.next('ar', key).formatted
}

export const fail = (message: string, code: string, status: 400 | 404 | 409 = 409) => new RuleError(message, status, code)

export function assertAccount(ctx: Ctx, id: string | null | undefined): void {
  if (!id) return
  const a = ctx.db.select().from(acc).where(and(eq(acc.id, id), eq(acc.empresaId, ctx.empresaId))).get()
  if (!a || !a.isDetail || !a.isActive) throw fail('La cuenta contable no existe, no es de detalle o está inactiva.', 'account_invalid', 400)
}

// Account of a setting, with where to set it when missing.
export function settingAccount(ctx: Ctx, key: string, label: string): string {
  const id = settingsOf(ctx).get<string | null>(MODULE, key)
  if (!id) throw fail(`Falta elegir la ${label} (Cuentas por cobrar › Configuración).`, 'account_missing')
  return id
}

// El Salvador: UTC−6 all year.
export const today = () => new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10)
