import { Decimal } from 'decimal.js'
import { toMoney, toQty } from '@accounting/shared'
import { newId } from '../contac/context.js'
import { ImportRefusedError } from '../contac/empresa.js'
import { str } from '../contac/source.js'
import type { SqlHandle } from '../contac/types.js'
import type { InvCtx } from './catalogs.js'
import { add } from './types.js'

const one = (db: SqlHandle, sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as { n: number }).n

// The history already contains the opening stock: loading both would count it twice.
export function assertCanImport(db: SqlHandle, empresaId: string): void {
  const opening = one(db,
    `SELECT COUNT(*) AS n FROM inv_documents d JOIN inv_movement_types t ON t.id = d.type_id
     WHERE d.empresa_id = ? AND d.legacy_key IS NULL AND d.status = 'aplicado' AND t.kind = 'inicial'`, empresaId)
  if (opening) {
    throw new ImportRefusedError(`La empresa ya tiene ${opening} documento(s) de inventario inicial cargados aquí; la historia del sistema anterior duplicaría las existencias. Anúlelos antes de importar.`)
  }
}

// Undoes a previous *import* so it can be repeated: documents and movements that
// came from the legacy. Catalogs stay (they may have been completed by hand).
export function wipeImported(db: SqlHandle, empresaId: string): { documents: number; movements: number } {
  const used = one(db,
    `SELECT COUNT(*) AS n FROM inv_movements r JOIN inv_movements o ON o.id = r.return_of JOIN inv_documents d ON d.id = o.document_id
     WHERE r.empresa_id = ? AND d.legacy_key IS NOT NULL`, empresaId)
  if (used) {
    throw new ImportRefusedError(`Hay ${used} devoluciones hechas aquí sobre documentos importados; no se puede reemplazar la importación.`)
  }
  const movements = db.prepare(
    'DELETE FROM inv_movements WHERE document_id IN (SELECT id FROM inv_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL)',
  ).run(empresaId) as { changes: number }
  const documents = db.prepare('DELETE FROM inv_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL').run(empresaId) as { changes: number }
  return { documents: documents.changes, movements: movements.changes }
}

// inv_cost_state from the movements (its value is by definition their sum).
export function rebuildCostState(ctx: InvCtx): void {
  type Row = { item_id: string; direction: string; quantity: string; unit_cost: string; total_cost: string; kind: string }
  const rows = ctx.db.prepare(
    `SELECT m.item_id, m.direction, m.quantity, m.unit_cost, m.total_cost, t.kind FROM inv_movements m
     JOIN inv_documents d ON d.id = m.document_id JOIN inv_movement_types t ON t.id = d.type_id
     WHERE m.empresa_id = ? ORDER BY m.date, m.created_at`,
  ).all(ctx.empresaId) as Row[]
  const state = new Map<string, { qty: Decimal; value: Decimal; last: string | null; lastOut: string }>()
  for (const r of rows) {
    const s = state.get(r.item_id) ?? { qty: new Decimal(0), value: new Decimal(0), last: null, lastOut: toQty(0) }
    const sign = r.direction === 'in' ? 1 : -1
    s.qty = s.qty.plus(new Decimal(r.quantity).mul(sign))
    s.value = s.value.plus(new Decimal(r.total_cost).mul(sign))
    if (r.direction === 'in' && (r.kind === 'compra' || r.kind === 'inicial')) s.last = r.unit_cost
    if (r.direction === 'out') s.lastOut = r.unit_cost
    state.set(r.item_id, s)
  }
  ctx.db.prepare('DELETE FROM inv_cost_state WHERE empresa_id = ?').run(ctx.empresaId)
  const insert = ctx.db.prepare(
    'INSERT INTO inv_cost_state (empresa_id, item_id, quantity, value, average_cost, last_cost, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
  for (const [itemId, s] of state) {
    // Without stock there is nothing to average: keep the cost last used, as cost.ts does.
    const average = s.qty.gt(0) ? s.value.div(s.qty) : new Decimal(s.lastOut)
    insert.run(ctx.empresaId, itemId, toQty(s.qty), toMoney(s.value), toQty(average), s.last, ctx.now)
  }
}

// CIERRE → closed months of the inventory area. A month already known here keeps its state.
export function importClosedMonths(ctx: InvCtx): void {
  const insert = ctx.db.prepare(
    `INSERT INTO core_periods (id, empresa_id, area, period, status, closed_by, closed_at, updated_at)
     VALUES (?, ?, 'inventory', ?, 'closed', ?, ?, ?) ON CONFLICT (empresa_id, area, period) DO NOTHING`,
  )
  for (const r of ctx.src.rows('CIERRE')) {
    const m = /^(\d{4})(0[1-9]|1[0-2])$/.exec(str(r['fecha']))
    if (!m || r['cerrado'] !== true) continue
    const done = insert.run(newId(), ctx.empresaId, `${m[1]}-${m[2]}`, ctx.userId, ctx.now, ctx.now) as { changes: number }
    if (done.changes) add(ctx.report, 'meses_cerrados')
  }
}
