import { and, asc, desc, eq, gte, isNotNull, lte, type SQL } from 'drizzle-orm'
import type { z } from 'zod'
import type { TaxBook, TaxEntry, taxListQuery } from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { TAX_AMOUNT_KEYS, type TaxAmountKey } from '@accounting/shared'
import { taxEntries as e } from '../schema.js'
import type { Ctx } from '../lib/context.js'

export type EntryRow = typeof e.$inferSelect

export function toEntry(r: EntryRow): TaxEntry {
  const amounts = Object.fromEntries(TAX_AMOUNT_KEYS.map((k) => [k, r[k]])) as Record<TaxAmountKey, string>
  const rest: Record<string, unknown> = { ...r }
  for (const k of [...TAX_AMOUNT_KEYS, 'empresaId', 'createdBy', 'voidedBy', 'voidedAt']) delete rest[k]
  return { ...(rest as Omit<TaxEntry, 'amounts'>), amounts }
}

export function findRow(ctx: Ctx, id: string): EntryRow {
  const row = ctx.db.select().from(e).where(and(eq(e.id, id), eq(e.empresaId, ctx.empresaId))).get()
  if (!row) throw new RuleError('El documento no existe en los libros de IVA.', 404, 'not_found')
  return row
}
export const getEntry = (ctx: Ctx, id: string): TaxEntry => toEntry(findRow(ctx, id))

// Active entries of the given books in a range of months, in book order.
export function entriesOf(ctx: Ctx, book: TaxBook, from: string, to: string, partyId?: string): EntryRow[] {
  const conds: SQL[] = [eq(e.empresaId, ctx.empresaId), eq(e.book, book), eq(e.status, 'activo'), gte(e.period, from), lte(e.period, to)]
  if (partyId) conds.push(eq(e.partyId, partyId))
  return ctx.db.select().from(e).where(and(...conds))
    .orderBy(asc(e.period), asc(e.documentDate), asc(e.documentTypeCode), asc(e.number)).all()
}

export function listEntries(ctx: Ctx, q: z.output<typeof taxListQuery>): TaxEntry[] {
  const conds: SQL[] = [eq(e.empresaId, ctx.empresaId), eq(e.book, q.book), eq(e.period, q.period)]
  if (!q.voided) conds.push(eq(e.status, 'activo'))
  const rows = ctx.db.select().from(e).where(and(...conds)).orderBy(desc(e.documentDate), desc(e.createdAt)).all()
  const text = q.q?.toLowerCase()
  const hit = (r: EntryRow) =>
    [r.number, r.partyName, r.partyNrc, r.partyNit, r.partyDui, r.generationCode, r.controlNo].some((v) => v?.toLowerCase().includes(text!))
  return (text ? rows.filter(hit) : rows).map(toEntry)
}

export function voidedEntries(ctx: Ctx, period: string): EntryRow[] {
  return ctx.db.select().from(e)
    .where(and(eq(e.empresaId, ctx.empresaId), eq(e.period, period), eq(e.status, 'anulado'), isNotNull(e.voidKind)))
    .orderBy(asc(e.documentDate), asc(e.number)).all()
}

// Classification used the last time with this supplier, to propose it again.
export function lastClassification(ctx: Ctx, partyId: string) {
  const row = ctx.db.select().from(e)
    .where(and(eq(e.empresaId, ctx.empresaId), eq(e.partyId, partyId), eq(e.book, 'compras'), eq(e.status, 'activo'), isNotNull(e.costClass)))
    .orderBy(desc(e.createdAt)).limit(1).get()
  return row ? { operationType: row.operationType, costClass: row.costClass, sector: row.sector, costType: row.costType } : null
}
