import { Decimal } from 'decimal.js'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { toMoney, type StockLine } from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { invDocuments as d, invMovements as m } from '../schema.js'
import type { Ctx } from '../lib/context.js'

// Live returns of a movement: those whose document was not voided.
function liveReturns(ctx: Ctx, movementIds: string[]) {
  if (!movementIds.length) return []
  return ctx.db.select({ of: m.returnOf, quantity: m.quantity, totalCost: m.totalCost }).from(m)
    .innerJoin(d, eq(d.id, m.documentId))
    .where(and(eq(m.empresaId, ctx.empresaId), inArray(m.returnOf, movementIds), isNull(m.reversalOf), eq(d.status, 'aplicado')))
    .all()
}

// The movement a line gives back, checked: same product and lot, opposite direction, still applied.
export function returnedMovement(ctx: Ctx, line: StockLine, n: number) {
  const row = ctx.db.select({ mov: m, status: d.status }).from(m).innerJoin(d, eq(d.id, m.documentId))
    .where(and(eq(m.id, line.returnOfMovementId!), eq(m.empresaId, ctx.empresaId), isNull(m.reversalOf))).get()
  if (!row || row.status !== 'aplicado') {
    throw new RuleError(`Línea ${n}: el movimiento que se devuelve no existe o está anulado.`, 409, 'return_invalid')
  }
  const { mov } = row
  if (mov.itemId !== line.itemId || mov.direction === line.direction || (line.lotNo && line.lotNo !== mov.lotNo)) {
    throw new RuleError(`Línea ${n}: la devolución no corresponde al producto, lote o dirección del movimiento original.`, 409, 'return_invalid')
  }
  return mov
}

// No line set gives back more than what is left of each movement. Checked before
// writing anything, adding up the lines that return the same movement.
export function assertReturnable(ctx: Ctx, lines: { quantity: string; original: typeof m.$inferSelect | null }[]): void {
  const asked = new Map<string, Decimal>()
  lines.forEach(({ quantity, original }, idx) => {
    if (!original) return
    const total = (asked.get(original.id) ?? new Decimal(0)).plus(quantity)
    asked.set(original.id, total)
    const left = liveReturns(ctx, [original.id]).reduce((a, r) => a.minus(r.quantity), new Decimal(original.quantity))
    if (left.lt(total)) {
      throw new RuleError(`Línea ${idx + 1}: se devuelve más de lo que queda por devolver (${left.toString()}).`, 409, 'return_exceeds')
    }
  })
}

// Value of a return at the original cost. Giving back all that is left takes all
// the value left, so several partial returns add up to the original to the cent.
// Reads what is already written: call it inside the transaction, line by line.
export function returnTotal(ctx: Ctx, original: typeof m.$inferSelect, quantity: string): string {
  const before = liveReturns(ctx, [original.id])
  const left = before.reduce((a, r) => a.minus(r.quantity), new Decimal(original.quantity))
  const value = before.reduce((a, r) => a.minus(r.totalCost), new Decimal(original.totalCost))
  return toMoney(left.equals(quantity) ? value : Decimal.min(value, new Decimal(quantity).mul(original.unitCost)))
}

// A document cannot be undone while something of it has been returned.
export function assertNoReturns(ctx: Ctx, movementIds: string[]): void {
  if (liveReturns(ctx, movementIds).length) {
    throw new RuleError('El documento tiene devoluciones; anule primero las devoluciones.', 409, 'has_returns')
  }
}
