import { and, asc, eq } from 'drizzle-orm'
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { faAssets } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { notFound, uniqueCode } from './common.js'

// Shared create/update/(de)activate for categories, locations and custodians.
type CatalogTable = SQLiteTable & {
  id: SQLiteColumn; empresaId: SQLiteColumn; code: SQLiteColumn; isActive: SQLiteColumn
}

export type CatalogSpec<Row> = {
  table: CatalogTable
  entity: string   // audit entity
  noun: string     // 'una clasificación'
  label: string    // 'La clasificación'
  assetColumn: SQLiteColumn // column of fa_assets that points here
  validate?: (ctx: Ctx, input: Record<string, unknown>, existing: Row | null) => void
}

export function catalog<Row extends { id: string; code: string; isActive: boolean }>(spec: CatalogSpec<Row>) {
  const t = spec.table
  const mine = (ctx: Ctx, id: string) => and(eq(t.id, id), eq(t.empresaId, ctx.empresaId))
  const find = (ctx: Ctx, id: string) =>
    ctx.db.select().from(t as never).where(mine(ctx, id)).get() as unknown as Row | undefined
  const get = (ctx: Ctx, id: string): Row => {
    const row = find(ctx, id)
    if (!row) throw notFound(spec.label)
    return row
  }

  function assertUnused(ctx: Ctx, row: Row): void {
    const n = ctx.db.select({ id: faAssets.id }).from(faAssets)
      .where(and(eq(faAssets.empresaId, ctx.empresaId), eq(faAssets.isActive, true), eq(spec.assetColumn, row.id))).all().length
    if (n > 0) {
      throw new RuleError(
        `${spec.label} ${row.code} tiene ${n} ${n === 1 ? 'activo vigente' : 'activos vigentes'}; cámbielos antes de desactivar.`,
        409, 'catalog_in_use',
      )
    }
  }

  return {
    find, get,
    list(ctx: Ctx, inactive = false): Row[] {
      const conds = [eq(t.empresaId, ctx.empresaId)]
      if (!inactive) conds.push(eq(t.isActive, true))
      return ctx.db.select().from(t as never).where(and(...conds)).orderBy(asc(t.code)).all() as unknown as Row[]
    },
    // For a reference typed on an asset: must exist and, if it is new there, be active.
    assertUsable(ctx: Ctx, id: string | null | undefined, current?: string | null): void {
      if (!id || id === current) return
      const row = find(ctx, id)
      if (!row) throw new RuleError(`${spec.label} no existe.`, 400, 'reference_invalid')
      if (!row.isActive) throw new RuleError(`${spec.label} ${row.code} no está vigente.`, 400, 'reference_invalid')
    },
    create(ctx: Ctx, input: Record<string, unknown> & { code: string }): Row {
      spec.validate?.(ctx, input, null)
      const id = newId()
      const now = nowIso()
      inTx(ctx, (tx) => {
        uniqueCode(spec.noun, input.code, () => {
          tx.db.insert(t).values({ ...input, id, empresaId: tx.empresaId, isActive: true, createdAt: now, updatedAt: now } as never).run()
        })
        auditIn(tx, 'crear', spec.entity, id, input)
      })
      return get(ctx, id)
    },
    update(ctx: Ctx, id: string, input: Record<string, unknown> & { code?: string }): Row {
      const before = get(ctx, id)
      spec.validate?.(ctx, input, before)
      inTx(ctx, (tx) => {
        uniqueCode(spec.noun, input.code ?? before.code, () => {
          tx.db.update(t).set({ ...input, updatedAt: nowIso() } as never).where(mine(tx, id)).run()
        })
        auditIn(tx, 'modificar', spec.entity, id, { before, after: input })
      })
      return get(ctx, id)
    },
    setActive(ctx: Ctx, id: string, active: boolean): Row {
      const row = get(ctx, id)
      if (row.isActive === active) return row
      if (!active) assertUnused(ctx, row)
      inTx(ctx, (tx) => {
        tx.db.update(t).set({ isActive: active, updatedAt: nowIso() } as never).where(mine(tx, id)).run()
        auditIn(tx, active ? 'reactivar' : 'desactivar', spec.entity, id)
      })
      return get(ctx, id)
    },
  }
}
