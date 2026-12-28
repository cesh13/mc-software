import path from 'node:path'
import { newId } from '../contac/context.js'
import type { SqlHandle } from '../contac/types.js'
import { resolveEmpresa } from '../common/empresa.js'
import { idsByCode, importCatalogs, type InvCtx } from './catalogs.js'
import { groupDocuments, pairTransfers } from './documents.js'
import { importMovementTypes } from './movement-types.js'
import { checkInventoryParity } from './parity.js'
import { inventoryDataDir, openSource, readMovements } from './source.js'
import { assertCanImport, importClosedMonths, rebuildCostState, wipeImported } from './state.js'
import { newInventoryReport, type InventoryImportOptions, type InventoryImportReport } from './types.js'
import { writeDocuments } from './write-documents.js'

const INSTALLED = "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'inv_documents'"
export const inventoryInstalled = (db: SqlHandle): boolean => (db.prepare(INSTALLED).get() as { n: number }).n > 0

// Imports INV64's catalogs and its whole kárdex with the costs already fixed
// (never recalculated), in one transaction, then compares the result with the
// balances the legacy stores. No accounting entries: CONTAC already has them.
// Idempotent by legacy key: a second run only adds documents that are new.
export function importInventory(db: SqlHandle, options: InventoryImportOptions): InventoryImportReport {
  if (!inventoryInstalled(db)) throw new Error('Active el módulo Inventario y reinicie el servicio antes de importar.')
  const report = newInventoryReport()
  const src = openSource(inventoryDataDir(path.resolve(options.sourceRoot)), report)
  const movements = readMovements(src, report)
  pairTransfers(movements, report)
  const now = options.now ?? new Date().toISOString()
  const userId = options.userId ?? 'importador'

  db.transaction(() => {
    const empresa = resolveEmpresa(db, options)
    report.empresa = empresa
    assertCanImport(db, empresa.id)
    if (options.replace) report.replaced = wipeImported(db, empresa.id)
    const scope = { db, empresaId: empresa.id }
    const ctx: InvCtx = {
      ...scope, report, src, userId, now,
      accounts: idsByCode(scope, 'coa_accounts', ' AND is_detail = 1 AND is_active = 1'),
      warehouses: idsByCode(scope, 'inv_warehouses'), items: idsByCode(scope, 'inv_items'),
    }
    importCatalogs(ctx, movements)
    writeDocuments(ctx, groupDocuments(movements, importMovementTypes(ctx, movements)))
    rebuildCostState(ctx)
    importClosedMonths(ctx)
    checkInventoryParity(ctx)
    db.prepare(
      `INSERT INTO core_audit_log (id, empresa_id, user_id, at, module, action, entity, entity_id, detail)
       VALUES (?, ?, ?, ?, 'legacy-import', 'importar', 'inventory', ?, ?)`,
    ).run(newId(), empresa.id, userId, now, empresa.id, JSON.stringify({
      counts: report.counts, concepts: report.concepts, replaced: report.replaced,
      differences: { stock: report.parity.quantityDifferences.length, cost: report.parity.costDifferences.length },
    }))
  })()
  return report
}
