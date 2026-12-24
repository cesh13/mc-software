import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import type { z } from 'zod'
import type { itemSaleInput, priceInput, priceListInput, SaleItem } from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { salDocuments as d, salItemSettings as k, salLines as l, salPriceLists as pl, salPrices as pr } from '../schema.js'
import { invGroupsRef as g, invItemsRef as i } from '../refs.js'
import { assertAccount, auditIn, fail, inTx, type Ctx } from '../lib/context.js'

export type ItemRow = SaleItem & { isActive: boolean; inventoryAccountId: string | null; cogsAccountId: string | null }

function select(ctx: Ctx, ids?: string[], inactive = false): ItemRow[] {
  return ctx.db.select({ i, g, k }).from(i).leftJoin(g, eq(g.id, i.groupId)).leftJoin(k, eq(k.itemId, i.id))
    .where(and(eq(i.empresaId, ctx.empresaId), ids ? inArray(i.id, ids) : inactive ? undefined : eq(i.isActive, true))).orderBy(asc(i.code)).all()
    .map((r) => ({
      id: r.i.id, code: r.i.code, name: r.i.name, unit: r.i.unit, isService: r.i.isService, tracksLots: r.i.tracksLots, isActive: r.i.isActive,
      salesAccountId: r.k?.salesAccountId ?? null, tax: r.k?.tax ?? 'gravado', unitCode: r.k?.unitCode ?? '59', price: r.k?.price ?? null,
      inventoryAccountId: r.i.inventoryAccountId ?? r.g?.inventoryAccountId ?? null, cogsAccountId: r.i.cogsAccountId ?? r.g?.cogsAccountId ?? null,
    }))
}

export const listItems = (ctx: Ctx): SaleItem[] => select(ctx).map(({ inventoryAccountId: _i, cogsAccountId: _c, isActive: _a, ...r }) => r)
export const itemsById = (ctx: Ctx, ids: string[]) => new Map(select(ctx, [...new Set(ids)]).map((r) => [r.id, r]))

export function saveItem(ctx: Ctx, itemId: string, input: z.output<typeof itemSaleInput>): SaleItem {
  const before = itemsById(ctx, [itemId]).get(itemId)
  if (!before) throw fail('El producto no existe.', 'item_invalid', 404)
  if (input.price !== before.price && !ctx.can('sal.price.manage')) throw fail('No tiene permiso para cambiar precios.', 'price_forbidden')
  assertAccount(ctx, input.salesAccountId)
  inTx(ctx, (tx) => {
    const values = { ...input, updatedAt: nowIso() }
    tx.db.insert(k).values({ itemId, empresaId: tx.empresaId, ...values }).onConflictDoUpdate({ target: k.itemId, set: values }).run()
    auditIn(tx, 'modificar', 'producto_venta', itemId, { before, after: input })
  })
  return itemsById(ctx, [itemId]).get(itemId)!
}

// ── Price lists ─────────────────────────────────────────────────────────
const cols = { id: pl.id, code: pl.code, name: pl.name, isActive: pl.isActive }
export const listPriceLists = (ctx: Ctx, inactive: boolean) =>
  ctx.db.select(cols).from(pl).where(and(eq(pl.empresaId, ctx.empresaId), inactive ? undefined : eq(pl.isActive, true))).orderBy(asc(pl.code)).all()

function priceList(ctx: Ctx, id: string) {
  const row = ctx.db.select(cols).from(pl).where(and(eq(pl.id, id), eq(pl.empresaId, ctx.empresaId))).get()
  if (!row) throw fail('La lista de precios no existe.', 'not_found', 404)
  return row
}

export function savePriceList(ctx: Ctx, input: z.output<typeof priceListInput>, id?: string) {
  if (id) priceList(ctx, id)
  const code = input.code.toUpperCase()
  const dup = ctx.db.select({ id: pl.id }).from(pl).where(and(eq(pl.empresaId, ctx.empresaId), eq(pl.code, code))).get()
  if (dup && dup.id !== id) throw fail(`Ya existe una lista con el código ${code}.`, 'code_duplicate')
  const rowId = id ?? newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    if (id) tx.db.update(pl).set({ ...input, code, updatedAt: now }).where(eq(pl.id, id)).run()
    else tx.db.insert(pl).values({ id: rowId, empresaId: tx.empresaId, ...input, code, createdAt: now, updatedAt: now }).run()
    auditIn(tx, id ? 'modificar' : 'crear', 'lista_precios', rowId, input)
  })
  return priceList(ctx, rowId)
}
export function setPriceListActive(ctx: Ctx, id: string, isActive: boolean) {
  priceList(ctx, id)
  inTx(ctx, (tx) => {
    tx.db.update(pl).set({ isActive, updatedAt: nowIso() }).where(eq(pl.id, id)).run()
    auditIn(tx, isActive ? 'reactivar' : 'desactivar', 'lista_precios', id)
  })
  return priceList(ctx, id)
}

// Prices of a list in force on a date, by product.
export function pricesOf(ctx: Ctx, listId: string, at: string): Record<string, { price: string; validFrom: string }> {
  priceList(ctx, listId)
  const rows = ctx.db.select().from(pr).where(and(eq(pr.listId, listId), lte(pr.validFrom, at))).orderBy(asc(pr.validFrom)).all()
  return Object.fromEntries(rows.map((r) => [r.itemId, { price: r.price, validFrom: r.validFrom }]))
}

export function setPrice(ctx: Ctx, listId: string, input: z.output<typeof priceInput>): void {
  priceList(ctx, listId)
  if (!itemsById(ctx, [input.itemId]).size) throw fail('El producto no existe.', 'item_invalid', 404)
  inTx(ctx, (tx) => {
    tx.db.insert(pr).values({ id: newId(), empresaId: tx.empresaId, listId, ...input, createdBy: tx.userId, createdAt: nowIso() })
      .onConflictDoUpdate({ target: [pr.listId, pr.itemId, pr.validFrom], set: { price: input.price } }).run()
    auditIn(tx, 'cambiar-precio', 'lista_precios', listId, input)
  })
}

// What the capture grid proposes: the customer's list or the general price (both
// without VAT) turned into the price of the document, and the last price charged.
export function suggestPrice(ctx: Ctx, q: { itemId: string; listId: string | null; partyId: string | null; type: string; at: string; vatRate: string }) {
  const item = itemsById(ctx, [q.itemId]).get(q.itemId)
  if (!item) throw fail('El producto no existe.', 'item_invalid', 404)
  const net = (q.listId ? pricesOf(ctx, q.listId, q.at)[q.itemId]?.price : null) ?? item.price
  const withVat = q.type === 'F' && item.tax === 'gravado'
  // Four decimals, as INV64 does (business-rules §3.2).
  const price = net && withVat ? new Decimal(net).times(new Decimal(q.vatRate).div(100).plus(1)).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString() : net
  const last = q.partyId
    ? ctx.db.select({ price: l.unitPrice, date: d.date, number: d.number }).from(l).innerJoin(d, eq(d.id, l.documentId))
      .where(and(eq(l.empresaId, ctx.empresaId), eq(l.itemId, q.itemId), eq(d.partyId, q.partyId), eq(d.status, 'emitido'), eq(d.type, q.type as 'C')))
      .orderBy(desc(d.date), desc(d.createdAt)).limit(1).get() ?? null
    : null
  return { price, last }
}
