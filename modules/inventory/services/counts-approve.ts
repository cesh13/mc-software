import { Decimal } from 'decimal.js'
import { eq } from 'drizzle-orm'
import { toQty, type InvCountLine } from '@accounting/shared'
import { nowIso, RuleError } from '@accounting/shared/server'
import { invCostState, invCountLines as cl, invCountSessions as cs } from '../schema.js'
import { auditIn, inTx, periodsOf, settingsOf, type Ctx } from '../lib/context.js'
import { movementTypes } from './catalogs.js'
import { getCount, sessionRow } from './counts-read.js'
import { assertCountOpen, COUNT_ENTITY } from './counts-write.js'
import { createDocument } from './documents-write.js'

function adjustmentType(ctx: Ctx, direction: 'in' | 'out'): string {
  const [key, what] = direction === 'in' ? ['countInTypeId', 'sobrantes'] : ['countOutTypeId', 'faltantes']
  const id = settingsOf(ctx).get<string | null>('inventory', key!)
  if (!id) {
    throw new RuleError(
      `Falta elegir el tipo de movimiento para los ${what} de la toma física (Inventario › Configuración).`, 409, 'count_type_missing',
    )
  }
  const type = movementTypes.get(ctx, id)
  if (type.direction !== direction) {
    throw new RuleError(`El tipo de movimiento ${type.code} no sirve para los ${what} de la toma física.`, 409, 'count_type_invalid')
  }
  return id
}

// A surplus comes in at the average cost in force, so it does not change it.
function costOf(ctx: Ctx, costs: Map<string, string>, l: InvCountLine): string {
  const cost = costs.get(l.itemId)
  if (cost === undefined) {
    throw new RuleError(
      `${l.itemCode} nunca ha tenido movimientos y no tiene costo. Registre su entrada con costo en Movimientos, con fecha de la toma física o anterior.`,
      409, 'count_cost_missing',
    )
  }
  return cost
}

// Approves the count: freezes the stock it was compared with and creates one
// entrada (surplus) and one salida (shortage), dated on the count's day and
// posted like any document. All in one transaction.
export function approveCount(ctx: Ctx, id: string): void {
  inTx(ctx, (tx) => {
    const session = sessionRow(tx, id)
    assertCountOpen(session)
    periodsOf(tx).assertOpen(session.date, ['inventory'])
    const count = getCount(tx, id)
    const counted = count.lines.filter((l) => l.difference !== null)
    if (!counted.length) throw new RuleError('La toma física no tiene cantidades contadas.', 409, 'count_empty')
    const surplus = counted.filter((l) => new Decimal(l.difference!).gt(0))
    const shortage = counted.filter((l) => new Decimal(l.difference!).lt(0))
    const costs = new Map(tx.db.select().from(invCostState).where(eq(invCostState.empresaId, tx.empresaId)).all()
      .map((s) => [s.itemId, s.averageCost]))
    const base = { date: session.date, warehouseId: session.warehouseId, reference: `Toma física ${session.number}`, notes: session.notes }
    const line = (l: InvCountLine) => ({
      itemId: l.itemId, quantity: toQty(new Decimal(l.difference!).abs()), lotNo: l.lotNo, expiresOn: l.expiresOn,
    })
    const inDocumentId = surplus.length
      ? createDocument(tx, {
          ...base, typeId: adjustmentType(tx, 'in'), lines: surplus.map((l) => ({ ...line(l), unitCost: costOf(tx, costs, l) })),
        })
      : null
    const outDocumentId = shortage.length
      ? createDocument(tx, { ...base, typeId: adjustmentType(tx, 'out'), lines: shortage.map(line) })
      : null
    for (const l of count.lines) tx.db.update(cl).set({ systemQty: l.systemQty }).where(eq(cl.id, l.id)).run()
    const now = nowIso()
    tx.db.update(cs).set({ status: 'aprobada', inDocumentId, outDocumentId, approvedAt: now, approvedBy: tx.userId, updatedAt: now })
      .where(eq(cs.id, id)).run()
    auditIn(tx, 'aprobar', COUNT_ENTITY, id, {
      number: session.number, counted: counted.length, notCounted: count.lines.length - counted.length,
      surplus: surplus.length, shortage: shortage.length, inDocumentId, outDocumentId,
    })
  })
}
