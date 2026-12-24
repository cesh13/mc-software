import { and, asc, eq } from 'drizzle-orm'
import type { SQLiteTable, SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { SALARY_PERMISSION } from '@accounting/shared'
import { glCostCentersRef as cc } from '../refs.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'

export const notFound = (what: string) => new RuleError(`${what} no existe.`, 404, 'not_found')
export const canSeeSalaries = (ctx: Ctx) => ctx.can(SALARY_PERMISSION)

// SQLite UNIQUE violation → friendly duplicate error.
export function uniqueOr(message: string, fn: () => void): void {
  try { fn() } catch (e) {
    if (e instanceof Error && /UNIQUE constraint failed/.test(e.message)) throw new RuleError(message, 409, 'code_duplicate')
    throw e
  }
}

export function assertCostCenter(ctx: Ctx, id: string | null | undefined): void {
  if (!id) return
  const row = ctx.db.select().from(cc).where(and(eq(cc.id, id), eq(cc.empresaId, ctx.empresaId))).get()
  if (!row?.isActive) throw new RuleError('El centro de costo no existe o está inactivo.', 400, 'cost_center_invalid')
}

type CatalogTable = SQLiteTable & { id: SQLiteColumn; empresaId: SQLiteColumn; code: SQLiteColumn; isActive: SQLiteColumn }

// Create/update/(de)activate of a small catalog with unique code (departments, positions).
export function catalog<Row extends { id: string; code: string; isActive: boolean }>(spec: {
  table: CatalogTable; entity: string; noun: string; label: string
  validate?: (ctx: Ctx, input: Record<string, unknown>) => void
}) {
  const t = spec.table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (ctx: Ctx) => ctx.db.select().from(t as any)
  const get = (ctx: Ctx, id: string): Row => {
    const row = rows(ctx).where(and(eq(t.id, id), eq(t.empresaId, ctx.empresaId))).get() as Row | undefined
    if (!row) throw notFound(spec.label)
    return row
  }
  const dup = (code: string) => `Ya existe ${spec.noun} con el código ${code}.`
  return {
    get,
    list(ctx: Ctx, inactive = false): Row[] {
      const conds = [eq(t.empresaId, ctx.empresaId)]
      if (!inactive) conds.push(eq(t.isActive, true))
      return rows(ctx).where(and(...conds)).orderBy(asc(t.code)).all() as Row[]
    },
    create(ctx: Ctx, input: Record<string, unknown> & { code: string }): Row {
      spec.validate?.(ctx, input)
      const id = newId()
      const now = nowIso()
      inTx(ctx, (tx) => {
        const values = { ...input, id, empresaId: tx.empresaId, isActive: true, createdAt: now, updatedAt: now }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        uniqueOr(dup(input.code), () => tx.db.insert(t).values(values as any).run())
        auditIn(tx, 'crear', spec.entity, id, input)
      })
      return get(ctx, id)
    },
    update(ctx: Ctx, id: string, input: Record<string, unknown> & { code?: string }): Row {
      const before = get(ctx, id)
      spec.validate?.(ctx, input)
      inTx(ctx, (tx) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        uniqueOr(dup(input.code ?? before.code), () => tx.db.update(t).set({ ...input, updatedAt: nowIso() } as any).where(eq(t.id, id)).run())
        auditIn(tx, 'modificar', spec.entity, id, { before, after: input })
      })
      return get(ctx, id)
    },
    setActive(ctx: Ctx, id: string, active: boolean): Row {
      get(ctx, id)
      inTx(ctx, (tx) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        tx.db.update(t).set({ isActive: active, updatedAt: nowIso() } as any).where(eq(t.id, id)).run()
        auditIn(tx, active ? 'reactivar' : 'desactivar', spec.entity, id)
      })
      return get(ctx, id)
    },
  }
}
