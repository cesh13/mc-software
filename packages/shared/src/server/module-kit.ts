import type { Context } from 'hono'
import { hasPermission, RuleError, type Db, type ModuleEnv } from './index.js'
import type { PeriodsService, SequencesService, SettingsService } from './contracts.js'
import type { ServiceContext, ServiceRegistry } from './services.js'

// What a module service needs from the request, and the few helpers every
// module repeats (docs/module-guide.md). `module` is the id used in the audit log.
export type Ctx = Omit<ServiceContext, 'services' | 'can'> & {
  module: string
  services: ServiceRegistry
  can: (permission: string) => boolean
}

export const contextFor = (module: string) => (c: Context<ModuleEnv>): Ctx => ({
  module,
  db: c.get('db'),
  empresaId: c.get('empresaId'),
  userId: c.get('user').id,
  role: c.get('user').role,
  audit: c.get('audit'),
  services: c.get('services'),
  can: (p) => hasPermission(c, p),
})

// Context of a provider: the consumer's, already on its transaction.
export function providerContext(module: string, s: ServiceContext): Ctx {
  if (!s.services) throw new Error(`${module}: the service context has no registry`)
  return { ...s, module, services: s.services, can: s.can ?? (() => false) }
}

export const periodsOf = (ctx: Ctx) => ctx.services.require<PeriodsService>('periods', ctx)
export const settingsOf = (ctx: Ctx) => ctx.services.require<SettingsService>('settings', ctx)

// Runs `fn` in one synchronous transaction, handing it a Ctx bound to `tx`.
export function inTx<T>(ctx: Ctx, fn: (tx: Ctx) => T): T {
  return ctx.db.transaction((tx) => fn({ ...ctx, db: tx as unknown as Db }))
}

export function auditIn(ctx: Ctx, action: string, entity: string, entityId: string, detail?: unknown): void {
  ctx.audit({ module: ctx.module, action, entity, entityId, detail }, ctx.db)
}

// Next number of a series ('000001'…). Call it inside the transaction that uses it.
export function nextNumber(ctx: Ctx, scope: string, key: string): string {
  const seq = ctx.services.require<SequencesService>('sequences', ctx)
  if (!seq.peek(scope, key)) seq.define({ scope, key, nextValue: 1, width: 6 })
  return seq.next(scope, key).formatted
}

export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    throw new RuleError('El cuerpo de la solicitud no es JSON válido.', 400, 'invalid_json')
  }
}

export const notFound = (what: string) => new RuleError(`${what} no existe.`, 404, 'not_found')

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Error && /UNIQUE constraint failed/.test(e.message)
}
