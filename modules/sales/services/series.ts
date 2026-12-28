import { and, asc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { SaleSeries, saleSeriesInput } from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { salSeries as s } from '../schema.js'
import { auditIn, fail, inTx, sequencesOf, type Ctx } from '../lib/context.js'

type Values = z.output<typeof saleSeriesInput>
const SCOPE = 'sales'
const WIDTH = 6

const own = (ctx: Ctx, id: string) => and(eq(s.id, id), eq(s.empresaId, ctx.empresaId))
const toSeries = (ctx: Ctx, r: typeof s.$inferSelect): SaleSeries => ({
  id: r.id, code: r.code, name: r.name, type: r.type, prefix: r.prefix, establishmentId: r.establishmentId, isActive: r.isActive,
  nextNumber: sequencesOf(ctx).peek(SCOPE, r.id)?.value ?? 1,
})

export const listSeries = (ctx: Ctx, inactive: boolean): SaleSeries[] =>
  ctx.db.select().from(s).where(and(eq(s.empresaId, ctx.empresaId), inactive ? undefined : eq(s.isActive, true))).orderBy(asc(s.code)).all()
    .map((r) => toSeries(ctx, r))

export function getSeries(ctx: Ctx, id: string): SaleSeries {
  const row = ctx.db.select().from(s).where(own(ctx, id)).get()
  if (!row) throw fail('La serie no existe.', 'series_invalid', 404)
  return toSeries(ctx, row)
}

export function saveSeries(ctx: Ctx, input: Values, id?: string): SaleSeries {
  const before = id ? getSeries(ctx, id) : null
  const { nextNumber, ...fields } = { ...input, code: input.code.toUpperCase() }
  if (before && before.type !== fields.type && before.nextNumber > 1) throw fail('La serie ya tiene documentos; no se le puede cambiar el tipo.', 'series_used')
  const dup = ctx.db.select({ id: s.id }).from(s).where(and(eq(s.empresaId, ctx.empresaId), eq(s.code, fields.code))).get()
  if (dup && dup.id !== id) throw fail(`Ya existe una serie con el código ${fields.code}.`, 'code_duplicate')
  const rowId = id ?? newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    if (id) tx.db.update(s).set({ ...fields, updatedAt: now }).where(own(tx, id)).run()
    else tx.db.insert(s).values({ id: rowId, empresaId: tx.empresaId, ...fields, createdAt: now, updatedAt: now }).run()
    // The counter never goes back (core sequences checks it).
    sequencesOf(tx).define({ scope: SCOPE, key: rowId, nextValue: nextNumber, width: WIDTH, prefix: fields.prefix })
    auditIn(tx, id ? 'modificar' : 'crear', 'serie', rowId, { before, after: input })
  })
  return getSeries(ctx, rowId)
}

export function setSeriesActive(ctx: Ctx, id: string, isActive: boolean): SaleSeries {
  getSeries(ctx, id)
  inTx(ctx, (tx) => {
    tx.db.update(s).set({ isActive, updatedAt: nowIso() }).where(own(tx, id)).run()
    auditIn(tx, isActive ? 'reactivar' : 'desactivar', 'serie', id)
  })
  return getSeries(ctx, id)
}

export const nextNumber = (ctx: Ctx, seriesId: string): string => sequencesOf(ctx).next(SCOPE, seriesId).formatted
