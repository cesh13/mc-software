import { createHash } from 'node:crypto'
import type { Context } from 'hono'
import {
  hasPermission, type Db, type EmpresaProfileReader, type ModuleEnv, type SecretsService, type SequencesService,
  type ServiceContext, type ServiceRegistry, type SettingsService, type TaxBooks,
} from '@accounting/shared/server'
import type { DteEnvironment } from '@accounting/shared'

export const MODULE = 'dte'

export type Ctx = ServiceContext & { services: ServiceRegistry }

export function ctxOf(c: Context<ModuleEnv>): Ctx {
  return {
    db: c.get('db'), empresaId: c.get('empresaId'), userId: c.get('user').id, role: c.get('user').role,
    audit: c.get('audit'), services: c.get('services'), can: (p) => hasPermission(c, p),
  }
}

// A provider receives the registry from the platform; without it nothing works.
export function fromService(s: ServiceContext): Ctx {
  if (!s.services) throw new Error('dte: the service context has no registry')
  return { ...s, services: s.services }
}

export const settingsOf = (ctx: Ctx) => ctx.services.require<SettingsService>('settings', ctx)
export const sequencesOf = (ctx: Ctx) => ctx.services.require<SequencesService>('sequences', ctx)
export const secretsOf = (ctx: Ctx) => ctx.services.require<SecretsService>('secrets', ctx)
export const profileOf = (ctx: Ctx) => ctx.services.require<EmpresaProfileReader>('empresaProfile', ctx).get()
export const taxBooksOf = (ctx: Ctx) => ctx.services.get<TaxBooks>('taxBooks', ctx)
export const environmentOf = (ctx: Ctx) => settingsOf(ctx).get<DteEnvironment>(MODULE, 'environment')

export function inTx<T>(ctx: Ctx, fn: (tx: Ctx) => T): T {
  return ctx.db.transaction((tx) => fn({ ...ctx, db: tx as unknown as Db }))
}

export function auditIn(ctx: Ctx, action: string, entity: string, entityId: string, detail?: unknown) {
  ctx.audit({ module: MODULE, action, entity, entityId, detail }, ctx.db)
}

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

// El Salvador has no daylight saving time: always UTC−6.
export function localNow(at = new Date()): { date: string; time: string } {
  const iso = new Date(at.getTime() - 6 * 3600_000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}
