import { reattributeEntries, type Reattribution } from '../common/reattribute.js'
import { hasTable } from '../banking/state.js'
import type { SqlHandle } from '../contac/types.js'

// Replacing the ledger import gives its entries new ids. The imported depreciations stay
// (the assets may have been edited here), so their entries go back to the ledger first
// and are found again by their legacy key afterwards.
// Entries of runs generated here have no legacy key: they still stop the replace.
export function releaseDepreciationEntries(db: SqlHandle, empresaId: string): Reattribution[] {
  if (!hasTable(db, 'fa_depreciation_runs')) return []
  const owned = db.prepare(
    `SELECT r.id AS id, r.legacy_key AS key FROM fa_depreciation_runs r JOIN gl_journal_entries e ON e.id = r.entry_id
     WHERE r.empresa_id = ? AND r.legacy_key IS NOT NULL AND e.source = 'activo_fijo' AND e.legacy_ref = r.legacy_key`,
  ).all(empresaId) as { id: string; key: string }[]
  const release = db.prepare("UPDATE gl_journal_entries SET source = 'importado', source_ref = legacy_ref WHERE empresa_id = ? AND legacy_ref = ? AND source = 'activo_fijo'")
  for (const r of owned) release.run(empresaId, r.key)
  return owned.map((r) => ({ legacyKey: r.key, toSource: 'activo_fijo', sourceRef: r.id, confidence: 'exacta' }))
}

export function relinkDepreciationEntries(db: SqlHandle, empresaId: string, owned: Reattribution[], opts: { userId: string; now: string }): void {
  if (!hasTable(db, 'fa_depreciation_runs')) return
  db.prepare(
    `UPDATE fa_depreciation_runs SET entry_id = (SELECT e.id FROM gl_journal_entries e WHERE e.empresa_id = fa_depreciation_runs.empresa_id AND e.legacy_ref = legacy_key)
     WHERE empresa_id = ? AND legacy_key IS NOT NULL AND entry_id IS NOT NULL`,
  ).run(empresaId)
  if (owned.length) reattributeEntries(db, empresaId, owned, opts)
}
