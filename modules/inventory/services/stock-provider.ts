import { Decimal } from 'decimal.js'
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import {
  isIsoDate, isMoney, isQty, STOCK_SOURCES, toMoney, toQty, type StockLine, type StockPostRequest, type StockPostResult, type StockRef,
} from '@accounting/shared'
import { newId, nowIso, RuleError, type ServiceContext, type Stock } from '@accounting/shared/server'
import { invDocuments as d, invItems as i, invMovements as m } from '../schema.js'
import { auditIn, periodsOf, type Ctx } from '../lib/context.js'
import { movementTypes, warehouses } from './catalogs.js'
import { costIn, costOut, costState } from './cost.js'
import { assertStock, checkLine } from './document-checks.js'
import { insertMovement, reverseDocument } from './documents-write.js'
import { nextNumber } from './numbering.js'
import { accountsOf } from './posting.js'
import { returnedMovement, assertReturnable, returnTotal } from './stock-returns.js'
import { onHand } from './stock.js'

const fail = (message: string, status: 400 | 404 | 409, code: string) => new RuleError(message, status, code)

function assertRef(ref: StockRef): void {
  if (!STOCK_SOURCES.includes(ref.source)) throw fail(`Origen no válido: ${ref.source}.`, 400, 'invalid_source')
  if (!ref.sourceRef?.trim()) throw fail('Falta la referencia del documento de origen.', 400, 'source_ref_required')
}

function findLive(ctx: Ctx, ref: StockRef) {
  assertRef(ref)
  return ctx.db.select().from(d).where(and(
    eq(d.empresaId, ctx.empresaId), eq(d.source, ref.source), eq(d.sourceRef, ref.sourceRef), eq(d.status, 'aplicado'),
  )).get()
}
type DocRow = NonNullable<ReturnType<typeof findLive>>

const movementsOf = (ctx: Ctx, documentId: string) => ctx.db.select().from(m)
  .where(and(eq(m.documentId, documentId), isNull(m.reversalOf))).orderBy(asc(m.lineNo)).all()

function resultOf(ctx: Ctx, doc: DocRow): StockPostResult {
  return {
    documentId: doc.id, totalCost: doc.totalCost,
    movements: movementsOf(ctx, doc.id).map((x) => ({
      movementId: x.id, lineIndex: x.lineNo - 1, unitCost: x.unitCost, totalCost: x.totalCost,
    })),
  }
}

// Fills in the lot of a return and rejects anything malformed, before writing.
function prepare(ctx: Ctx, req: StockPostRequest) {
  assertRef(req)
  if (!isIsoDate(req.date)) throw fail('Fecha inválida (AAAA-MM-DD).', 400, 'invalid_date')
  if (!req.lines.length) throw fail('El documento no tiene líneas de inventario.', 400, 'no_lines')
  const type = movementTypes.get(ctx, req.movementTypeId)
  if (!type.isActive) throw fail(`El tipo de movimiento ${type.code} está inactivo.`, 409, 'type_inactive')
  for (const id of new Set(req.lines.map((l) => l.warehouseId))) {
    const w = warehouses.get(ctx, id)
    if (!w.isActive) throw fail(`La bodega ${w.code} está inactiva.`, 409, 'warehouse_inactive')
  }
  const items = new Map(ctx.db.select().from(i)
    .where(and(eq(i.empresaId, ctx.empresaId), inArray(i.id, [...new Set(req.lines.map((l) => l.itemId))]))).all().map((r) => [r.id, r]))
  const lines = req.lines.map((l, idx) => {
    const n = idx + 1
    if (l.direction !== type.direction) throw fail(`Línea ${n}: la dirección no es la del tipo de movimiento ${type.code}.`, 400, 'direction_invalid')
    if (!isQty(l.quantity) || !new Decimal(l.quantity).gt(0)) throw fail(`Línea ${n}: la cantidad debe ser mayor que cero.`, 400, 'quantity_invalid')
    if (l.totalCost != null && (!isMoney(l.totalCost) || l.totalCost.startsWith('-'))) throw fail(`Línea ${n}: valor total inválido.`, 400, 'cost_invalid')
    if (l.unitCost != null && (!isQty(l.unitCost) || l.unitCost.startsWith('-'))) throw fail(`Línea ${n}: costo unitario inválido.`, 400, 'cost_invalid')
    // A stated total decides; the unit cost is what results from it.
    const unitCost = l.totalCost != null ? toQty(new Decimal(l.totalCost).div(l.quantity)) : l.unitCost
    const original = l.returnOfMovementId ? returnedMovement(ctx, l, n) : null
    const lotNo = original ? original.lotNo : items.get(l.itemId)?.tracksLots ? l.lotNo || null : null
    // A return has its cost already; the placeholder only satisfies the "cost required" rule.
    checkLine(items.get(l.itemId), { ...l, quantity: toQty(l.quantity), lotNo, unitCost: original ? '0' : unitCost }, n, l.direction)
    return { ...l, unitCost, quantity: toQty(l.quantity), lotNo, expiresOn: lotNo ? l.expiresOn ?? original?.expiresOn ?? null : null, original }
  })
  return { type, lines, codes: new Map([...items.values()].map((x) => [x.id, x.code])) }
}
type Prepared = ReturnType<typeof prepare>

const lineKey = (l: Pick<StockLine, 'itemId' | 'warehouseId' | 'direction' | 'quantity' | 'lotNo' | 'expiresOn'>, cost: string, returnOf?: string | null) =>
  [l.itemId, l.warehouseId, l.direction, l.quantity, l.lotNo ?? '', l.expiresOn ?? '', cost, returnOf ?? ''].join('|')

// Whether the document already holds exactly this request (costs only where the caller gives them).
function sameContent(ctx: Ctx, doc: DocRow, req: StockPostRequest, p: Prepared): boolean {
  if (doc.typeId !== p.type.id || doc.date !== req.date || (doc.reference ?? '') !== (req.reference ?? '')) return false
  const own = (direction: string, returnOf?: string | null) => direction === 'in' && !returnOf
  const saved = movementsOf(ctx, doc.id).map((x) => lineKey(x, own(x.direction, x.returnOf) ? x.unitCost : '', x.returnOf))
  const asked = p.lines.map((l) => lineKey(l, own(l.direction, l.returnOfMovementId) ? toQty(l.unitCost!) : '', l.returnOfMovementId))
  return saved.length === asked.length && saved.every((k, n) => k === asked[n])
}

function post(ctx: Ctx, req: StockPostRequest): StockPostResult {
  const p = prepare(ctx, req)
  const live = findLive(ctx, req)
  // Before checking stock and period: a retry must not fail because of what it already did.
  if (live) {
    if (sameContent(ctx, live, req, p)) return resultOf(ctx, live)
    throw fail(`El documento ${req.sourceRef} ya movió existencias; para cambiarlo, reverse y vuelva a registrar.`, 409, 'already_posted')
  }
  const { type, lines, codes } = p
  periodsOf(ctx).assertOpen(req.date, ['inventory'])
  assertStock(ctx, lines.filter((l) => l.direction === 'out'), req.allowNegative, codes)
  assertReturnable(ctx, lines)
  const id = newId()
  const now = nowIso()
  const number = nextNumber(ctx, 'inv_document', type.id)
  ctx.db.insert(d).values({
    id, empresaId: ctx.empresaId, typeId: type.id, number, date: req.date, warehouseId: lines[0]!.warehouseId,
    reference: req.reference ?? null, status: 'aplicado', totalCost: '0.00', source: req.source, sourceRef: req.sourceRef,
    createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  let total = new Decimal(0)
  lines.forEach((l, idx) => {
    const known = l.original ? { total: returnTotal(ctx, l.original, l.quantity) } : undefined
    const c = l.direction === 'in'
      ? costIn(ctx, l.itemId, l.quantity, known ?? (l.totalCost != null ? { total: l.totalCost, isPurchase: true } : { unitCost: l.unitCost! }))
      : costOut(ctx, l.itemId, l.quantity, known)
    insertMovement(ctx, id, {
      lineNo: idx + 1, itemId: l.itemId, warehouseId: l.warehouseId, direction: l.direction, quantity: l.quantity,
      unitCost: c.unitCost, totalCost: c.total, lotNo: l.lotNo, expiresOn: l.expiresOn, date: req.date, returnOf: l.original?.id ?? null,
    })
    total = total.plus(c.total)
  })
  ctx.db.update(d).set({ totalCost: toMoney(total) }).where(eq(d.id, id)).run()
  auditIn(ctx, 'crear', 'movimiento_inventario', id, {
    via: req.source, sourceRef: req.sourceRef, type: type.code, number, date: req.date, lines: lines.length, totalCost: toMoney(total),
  })
  return resultOf(ctx, findLive(ctx, req)!)
}

// Implementation of the `stock` contract. It never opens a transaction (the
// consumer's context is on its own) and never posts to the ledger: the consumer
// includes the returned costs in its own entry.
export function stockProvider(s: ServiceContext): Stock {
  if (!s.services) throw new Error('stock: the service context has no registry')
  const ctx: Ctx = { ...s, services: s.services, can: s.can ?? (() => false) }
  return {
    post: (req) => post(ctx, req),
    reverse: (ref, opts) => {
      const doc = findLive(ctx, ref)
      if (!doc) throw fail(`El documento ${ref.sourceRef} no tiene movimientos de inventario vigentes.`, 404, 'stock_not_found')
      if (!isIsoDate(opts.date) || opts.date < doc.date) throw fail('La fecha del reverso no puede ser anterior a la del documento.', 400, 'invalid_date')
      const result = reverseDocument(ctx, doc, opts)
      auditIn(ctx, 'anular', 'movimiento_inventario', doc.id, { via: ref.source, sourceRef: ref.sourceRef, reason: opts.reason, date: opts.date })
      return result
    },
    find: (ref) => {
      const doc = findLive(ctx, ref)
      return doc ? resultOf(ctx, doc) : null
    },
    onHand: (q) => onHand(ctx, q),
    averageCost: (itemId) => costState(ctx, itemId).averageCost,
    accountsOf: (itemIds) => new Map([...accountsOf(ctx, itemIds)].map(([id, a]) => [id, { inventory: a.inventory, cogs: a.cogs }])),
  }
}
