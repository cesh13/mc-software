import { and, asc, eq } from 'drizzle-orm'
import { integer, sqliteTable, text, type SQLiteColumn, type SQLiteTable } from 'drizzle-orm/sqlite-core'
import { Hono } from 'hono'
import type { z } from 'zod'
import { newId, nowIso, requirePermission, RuleError, type ModuleEnv } from './index.js'
import { auditIn, contextFor, inTx, isUniqueViolation, notFound, readJson, type Ctx } from './module-kit.js'

// Small catalogs of a module (banks, document types…): create, modify,
// (de)activate, never delete. Table and route in one place.
type CatalogTable = SQLiteTable & { id: SQLiteColumn; empresaId: SQLiteColumn; code: SQLiteColumn; isActive: SQLiteColumn }

export type CatalogSpec<Row> = {
  table: CatalogTable
  entity: string // audit entity
  noun: string   // 'un banco'
  label: string  // 'El banco'
  validate?: (ctx: Ctx, input: Record<string, unknown>, existing: Row | null) => void
}

export function catalog<Row extends { id: string; code: string; isActive: boolean }>(spec: CatalogSpec<Row>) {
  const t = spec.table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const q = (ctx: Ctx) => ctx.db.select().from(t as any)
  const get = (ctx: Ctx, id: string): Row => {
    const row = q(ctx).where(and(eq(t.id, id), eq(t.empresaId, ctx.empresaId))).get() as Row | undefined
    if (!row) throw notFound(spec.label)
    return row
  }
  const list = (ctx: Ctx, inactive = false): Row[] =>
    q(ctx).where(and(eq(t.empresaId, ctx.empresaId), inactive ? undefined : eq(t.isActive, true))).orderBy(asc(t.code)).all() as Row[]
  const write = (fn: () => void, code: string) => {
    try { fn() } catch (e) {
      if (isUniqueViolation(e)) throw new RuleError(`Ya existe ${spec.noun} con el código ${code}.`, 409, 'code_duplicate')
      throw e
    }
  }
  const set = (ctx: Ctx, id: string, values: Record<string, unknown>) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ctx.db.update(t).set({ ...values, updatedAt: nowIso() } as any).where(eq(t.id, id)).run()
  return {
    get, list,
    create(ctx: Ctx, input: Record<string, unknown> & { code: string }): Row {
      spec.validate?.(ctx, input, null)
      const id = newId()
      const now = nowIso()
      inTx(ctx, (tx) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        write(() => tx.db.insert(t).values({ ...input, id, empresaId: tx.empresaId, isActive: true, createdAt: now, updatedAt: now } as any).run(), input.code)
        auditIn(tx, 'crear', spec.entity, id, input)
      })
      return get(ctx, id)
    },
    update(ctx: Ctx, id: string, input: Record<string, unknown> & { code?: string }): Row {
      const before = get(ctx, id)
      spec.validate?.(ctx, { ...before, ...input }, before)
      inTx(ctx, (tx) => {
        write(() => set(tx, id, input), input.code ?? before.code)
        auditIn(tx, 'modificar', spec.entity, id, { before, after: input })
      })
      return get(ctx, id)
    },
    setActive(ctx: Ctx, id: string, active: boolean): Row {
      if (get(ctx, id).isActive === active) {
        throw new RuleError(`${spec.label} ya está en ese estado.`, 409, active ? 'already_active' : 'already_inactive')
      }
      inTx(ctx, (tx) => {
        set(tx, id, { isActive: active })
        auditIn(tx, active ? 'reactivar' : 'desactivar', spec.entity, id)
      })
      return get(ctx, id)
    },
  }
}
export type Catalog = {
  get(ctx: Ctx, id: string): unknown
  list(ctx: Ctx, inactive?: boolean): unknown
  create(ctx: Ctx, input: never): unknown
  update(ctx: Ctx, id: string, input: never): unknown
  setActive(ctx: Ctx, id: string, active: boolean): unknown
}

// GET / · GET /:id · POST / · PATCH /:id · POST /:id/deactivate · POST /:id/reactivate
export function catalogRouter(module: string, svc: Catalog, schema: z.ZodObject, permission: string) {
  const ctxOf = contextFor(module)
  const view = requirePermission(`${permission}.view`)
  const manage = requirePermission(`${permission}.manage`)
  // Only the keys that were sent: a default must not overwrite what is stored.
  const partial = async (c: Parameters<typeof readJson>[0]) => {
    const body = await readJson(c)
    const sent = Object.keys((body ?? {}) as object)
    const out = schema.partial().parse(body) as Record<string, unknown>
    return Object.fromEntries(Object.entries(out).filter(([k]) => sent.includes(k)))
  }
  return new Hono<ModuleEnv>()
    .get('/', view, (c) => c.json(svc.list(ctxOf(c), c.req.query('inactive') === '1') as object))
    .get('/:id', view, (c) => c.json(svc.get(ctxOf(c), c.req.param('id')) as object))
    .post('/', manage, async (c) => c.json(svc.create(ctxOf(c), schema.parse(await readJson(c)) as never) as object, 201))
    .patch('/:id', manage, async (c) => c.json(svc.update(ctxOf(c), c.req.param('id'), (await partial(c)) as never) as object))
    .post('/:id/deactivate', manage, (c) => c.json(svc.setActive(ctxOf(c), c.req.param('id'), false) as object))
    .post('/:id/reactivate', manage, (c) => c.json(svc.setActive(ctxOf(c), c.req.param('id'), true) as object))
}

// Read-only view of coa_accounts, owned by chart-of-accounts.
const accounts = sqliteTable('coa_accounts', {
  id: text('id').primaryKey(),
  empresaId: text('empresa_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  isDetail: integer('is_detail', { mode: 'boolean' }).notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
})

// An account a module posts to must be a detail, active account of the empresa.
// `label` reads after "La": 'cuenta contable'.
export function assertAccount(ctx: Ctx, accountId: string | null | undefined, label: string, types?: string[]): void {
  if (!accountId) return
  const row = ctx.db.select().from(accounts).where(and(eq(accounts.id, accountId), eq(accounts.empresaId, ctx.empresaId))).get()
  const fail = (why: string) => new RuleError(`La ${label} ${why}.`, 400, 'account_invalid')
  if (!row) throw fail('no existe en el catálogo de esta empresa')
  if (!row.isDetail) throw fail(`(${row.code}) no es de detalle`)
  if (!row.isActive) throw fail(`(${row.code}) está inactiva`)
  if (types && !types.includes(row.type)) throw fail(`(${row.code}) debe ser de ${types.join(' o ')}`)
}

export function accountNames(ctx: Ctx): Map<string, { code: string; name: string }> {
  return new Map(ctx.db.select().from(accounts).where(eq(accounts.empresaId, ctx.empresaId)).all()
    .map((r) => [r.id, { code: r.code, name: r.name }]))
}
