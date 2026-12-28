import { Decimal } from 'decimal.js'
import { toMoney, toQty } from '@accounting/shared'
import { str } from '../contac/source.js'
import type { InvCtx } from './catalogs.js'
import { checkBalances, type ParityMovement } from './parity-balances.js'
import { codeOf, dec } from './source.js'
import type { StockDifference } from './types.js'

// The stored average keeps five decimals but comes from re-valued months.
const COST_TOLERANCE = 0.01
const WAREHOUSE_COLUMNS = 15

type Sum = { qty: Decimal; value: Decimal }
const bump = (map: Map<string, Sum>, key: string, m: ParityMovement) => {
  const s = map.get(key) ?? { qty: new Decimal(0), value: new Decimal(0) }
  s.qty = s.qty.plus(m.qty)
  s.value = s.value.plus(m.value)
  map.set(key, s)
}

// Imported movements only: what was captured here is not in the legacy figures.
function importedMovements(ctx: InvCtx): ParityMovement[] {
  const rows = ctx.db.prepare(
    `SELECT i.legacy_key AS item, w.code AS warehouse, m.lot_no AS lot, m.date, m.direction, m.quantity, m.total_cost AS total
     FROM inv_movements m JOIN inv_documents d ON d.id = m.document_id
     JOIN inv_items i ON i.id = m.item_id JOIN inv_warehouses w ON w.id = m.warehouse_id
     WHERE m.empresa_id = ? AND d.legacy_key IS NOT NULL AND m.reversal_of IS NULL ORDER BY m.date`,
  ).all(ctx.empresaId) as { item: string; warehouse: string; lot: string | null; date: string; direction: string; quantity: string; total: string }[]
  return rows.map((r) => {
    const sign = r.direction === 'in' ? 1 : -1
    return {
      item: r.item, warehouse: r.warehouse, lot: r.lot ?? '', period: r.date.slice(0, 7).replace('-', ''),
      qty: new Decimal(r.quantity).mul(sign), value: new Decimal(r.total).mul(sign),
    }
  })
}

// Compares, never corrects (data-model.md §3.3): ARTICULO's stock and average,
// then the month balances. Differences are listed for the business to decide.
export function checkInventoryParity(ctx: InvCtx): void {
  const movements = importedMovements(ctx)
  const byItem = new Map<string, Sum>()
  const byWarehouse = new Map<string, Sum>()
  for (const m of movements) {
    bump(byItem, m.item, m)
    bump(byWarehouse, `${m.item}|${m.warehouse}`, m)
  }
  const { parity } = ctx.report
  for (const r of ctx.src.rows('ARTICULO', true)) {
    const item = codeOf(r['modelo'])
    if (!item || r['esserv'] === true) continue
    parity.itemsCompared++
    const sum = byItem.get(item) ?? { qty: new Decimal(0), value: new Decimal(0) }
    const warehouses: string[] = []
    let stored = new Decimal(0)
    for (let n = 1; n <= WAREHOUSE_COLUMNS; n++) {
      const legacy = dec(r[`bodega${n}`])
      const here = byWarehouse.get(`${item}|${n}`)?.qty ?? new Decimal(0)
      stored = stored.plus(legacy)
      if (!legacy.equals(here)) warehouses.push(`${n}: ${toQty(legacy)} / ${toQty(here)}`)
    }
    const legacyCost = dec(r['costo_prom'])
    const cost = sum.qty.gt(0) ? sum.value.div(sum.qty) : new Decimal(0)
    const diff: StockDifference = {
      item, legacyQty: toQty(stored), computedQty: toQty(sum.qty), legacyCost: toQty(legacyCost), computedCost: toQty(cost), warehouses,
    }
    if (warehouses.length) parity.quantityDifferences.push(diff)
    if (sum.qty.gt(0) && cost.minus(legacyCost).abs().gt(COST_TOLERANCE)) parity.costDifferences.push(diff)
    if (sum.qty.isZero() && !sum.value.isZero()) parity.residues.push({ item, value: toMoney(sum.value) })
  }
  parity.balances = [
    checkBalances(ctx.src.rows('MESES'), 'MESES', movements, {
      movementKey: (m) => m.item, rowKey: (r) => codeOf(r['modelo']), quantity: 'fin', value: 'costof',
    }),
    checkBalances(ctx.src.rows('BODMES'), 'BODMES', movements, {
      movementKey: (m) => `${m.item} bodega ${m.warehouse}`, rowKey: (r) => `${codeOf(r['modelo'])} bodega ${str(r['bodega'])}`, quantity: 'final', value: 'costof',
    }),
    checkBalances(ctx.src.rows('SALDOLO'), 'SALDOLO', movements, {
      movementKey: (m) => `${m.item} bodega ${m.warehouse} lote ${m.lot}`,
      rowKey: (r) => `${codeOf(r['modelo'])} bodega ${str(r['bodega'])} lote ${codeOf(r['lote'])}`, quantity: 'fin',
    }),
  ].filter((b) => b.rowsCompared > 0)
}
