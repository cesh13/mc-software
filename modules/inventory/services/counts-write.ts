import { and, asc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { countInput, countLinesInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { invCountLines as cl, invCountSessions as cs, invItems as i } from '../schema.js'
import { auditIn, inTx, periodsOf, type Ctx } from '../lib/context.js'
import { groups, warehouses } from './catalogs.js'
import { countKey, sessionRow, stockForCount, type SessionRow } from './counts-read.js'
import { nextNumber } from './numbering.js'

export const COUNT_ENTITY = 'toma_fisica'

export function assertCountOpen(row: SessionRow): void {
  if (row.status !== 'abierta') {
    throw new RuleError(`La toma física ${row.number} ya está ${row.status}.`, 409, 'count_not_open')
  }
}

type NewLine = { itemId: string; lotNo: string | null; expiresOn: string | null; countedQty: string | null }

function insertLines(ctx: Ctx, sessionId: string, from: number, lines: NewLine[]): void {
  const now = nowIso()
  lines.forEach((l, n) => ctx.db.insert(cl).values({
    ...l, id: newId(), empresaId: ctx.empresaId, sessionId, lineNo: from + n, createdAt: now, updatedAt: now,
  }).run())
}

// Opens a count with the products (and lots) that have stock at the date, in code order.
export function createCount(ctx: Ctx, input: z.output<typeof countInput>): string {
  const warehouse = warehouses.get(ctx, input.warehouseId)
  if (!warehouse.isActive) throw new RuleError(`La bodega ${warehouse.code} está inactiva.`, 409, 'warehouse_inactive')
  if (input.groupId) groups.get(ctx, input.groupId)
  periodsOf(ctx).assertOpen(input.date, ['inventory'])
  const { stock } = stockForCount(ctx, warehouse.id, input.date)
  const byItem = new Map<string, NewLine[]>()
  for (const [key, s] of stock) {
    if (s.qty.isZero()) continue
    const [itemId, lot] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)]
    const list = byItem.get(itemId) ?? []
    list.push({ itemId, lotNo: lot || null, expiresOn: lot ? s.expiresOn : null, countedQty: null })
    byItem.set(itemId, list)
  }
  const conds = [eq(i.empresaId, ctx.empresaId), eq(i.isService, false)]
  if (input.groupId) conds.push(eq(i.groupId, input.groupId))
  const items = ctx.db.select({ id: i.id, isActive: i.isActive, tracksLots: i.tracksLots }).from(i)
    .where(and(...conds)).orderBy(asc(i.code)).all()
  const lines = items.flatMap((it) => {
    const own = byItem.get(it.id)
    if (own) return own.sort((a, b) => (a.lotNo ?? '').localeCompare(b.lotNo ?? ''))
    // Without stock there is no lot to count: a lot found is added by hand.
    return input.includeZero && it.isActive && !it.tracksLots
      ? [{ itemId: it.id, lotNo: null, expiresOn: null, countedQty: null }] : []
  })
  return inTx(ctx, (tx) => {
    const id = newId()
    const number = nextNumber(tx, 'inv_count', 'session')
    const now = nowIso()
    tx.db.insert(cs).values({
      id, empresaId: tx.empresaId, number, date: input.date, warehouseId: warehouse.id, groupId: input.groupId ?? null,
      notes: input.notes ?? null, status: 'abierta', createdBy: tx.userId, createdAt: now, updatedAt: now,
    }).run()
    insertLines(tx, id, 1, lines)
    auditIn(tx, 'crear', COUNT_ENTITY, id, { number, date: input.date, warehouse: warehouse.code, lines: lines.length })
    return id
  })
}

// Saves counted quantities and adds products found that were not on the sheet.
export function saveCountLines(ctx: Ctx, id: string, input: z.output<typeof countLinesInput>): void {
  inTx(ctx, (tx) => {
    const session = sessionRow(tx, id)
    assertCountOpen(session)
    const current = tx.db.select().from(cl).where(eq(cl.sessionId, id)).all()
    const byId = new Map(current.map((l) => [l.id, l]))
    const keys = new Set(current.map((l) => countKey(l.itemId, l.lotNo)))
    const added: NewLine[] = []
    let changed = 0
    for (const l of input.lines) {
      if (l.id) {
        const old = byId.get(l.id)
        if (!old) throw new RuleError('Una línea no pertenece a esta toma física.', 400, 'count_line_invalid')
        if (old.countedQty === l.countedQty) continue
        tx.db.update(cl).set({ countedQty: l.countedQty, updatedAt: nowIso() }).where(eq(cl.id, l.id)).run()
        changed++
        continue
      }
      const item = tx.db.select().from(i).where(and(eq(i.id, l.itemId), eq(i.empresaId, tx.empresaId))).get()
      if (!item) throw new RuleError('El producto no existe.', 400, 'item_invalid')
      if (!item.isActive) throw new RuleError(`El producto ${item.code} está inactivo.`, 409, 'item_inactive')
      if (item.isService) throw new RuleError(`${item.code} es un servicio y no lleva existencias.`, 409, 'item_service')
      if (item.tracksLots && !l.lotNo) throw new RuleError(`${item.code} lleva lote; escriba el número de lote.`, 400, 'lot_required')
      const lotNo = item.tracksLots ? l.lotNo ?? null : null
      const key = countKey(item.id, lotNo)
      if (keys.has(key)) {
        throw new RuleError(`${item.code}${lotNo ? ` lote ${lotNo}` : ''} ya está en la toma física.`, 409, 'count_line_duplicate')
      }
      keys.add(key)
      added.push({ itemId: item.id, lotNo, expiresOn: lotNo ? l.expiresOn ?? null : null, countedQty: l.countedQty })
    }
    if (!changed && !added.length) return
    insertLines(tx, id, Math.max(0, ...current.map((l) => l.lineNo)) + 1, added)
    tx.db.update(cs).set({ updatedAt: nowIso() }).where(eq(cs.id, id)).run()
    auditIn(tx, 'modificar', COUNT_ENTITY, id, { changed, added: added.length })
  })
}

export function discardCount(ctx: Ctx, id: string): void {
  inTx(ctx, (tx) => {
    const session = sessionRow(tx, id)
    assertCountOpen(session)
    tx.db.update(cs).set({ status: 'descartada', updatedAt: nowIso() }).where(eq(cs.id, id)).run()
    auditIn(tx, 'descartar', COUNT_ENTITY, id, { number: session.number })
  })
}
