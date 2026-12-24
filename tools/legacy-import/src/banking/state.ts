import type { SqlHandle } from '../contac/types.js'
import { ImportRefusedError } from '../common/refused.js'

const count = (db: SqlHandle, sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as { n: number }).n
export const hasTable = (db: SqlHandle, name: string): boolean =>
  count(db, "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?", name) > 0

const IMPORTED_BANK = 'SELECT id FROM bnk_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL'
const IMPORTED_AP = 'SELECT id FROM ap_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL'

// Work done here on top of what was imported: replacing would lose it.
function assertUntouched(db: SqlHandle, empresaId: string): void {
  const checks: [table: string, what: string, sql: string][] = [
    ['bnk_documents', 'movimientos bancarios hechos aquí', 'SELECT COUNT(*) AS n FROM bnk_documents WHERE empresa_id = ? AND legacy_key IS NULL'],
    ['bnk_documents', 'movimientos importados que se modificaron o anularon aquí',
      "SELECT COUNT(*) AS n FROM bnk_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL AND (origin <> 'importado' OR voided_at IS NOT NULL)"],
    ['bnk_reconciliations', 'conciliaciones', 'SELECT COUNT(*) AS n FROM bnk_reconciliations WHERE empresa_id = ?'],
    ['ap_documents', 'comprobantes de compra ingresados aquí', 'SELECT COUNT(*) AS n FROM ap_documents WHERE empresa_id = ? AND legacy_key IS NULL'],
    ['ap_documents', 'comprobantes importados que se modificaron o anularon aquí',
      'SELECT COUNT(*) AS n FROM ap_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL AND (voided_at IS NOT NULL OR updated_at <> created_at)'],
    ['ap_payments', 'abonos hechos aquí', 'SELECT COUNT(*) AS n FROM ap_payments WHERE empresa_id = ? AND (legacy_key IS NULL OR voided_at IS NOT NULL)'],
    ['ap_provisions', 'provisiones hechas o anuladas aquí', 'SELECT COUNT(*) AS n FROM ap_provisions WHERE empresa_id = ? AND (legacy_key IS NULL OR voided_at IS NOT NULL)'],
    ['ap_quedans', 'quedan hechos o anulados aquí', 'SELECT COUNT(*) AS n FROM ap_quedans WHERE empresa_id = ? AND (legacy_key IS NULL OR voided_at IS NOT NULL)'],
  ]
  for (const [table, what, sql] of checks) {
    const n = hasTable(db, table) ? count(db, sql, empresaId) : 0
    if (n) throw new ImportRefusedError(`La empresa tiene ${n} ${what}; no se puede reemplazar la importación anterior.`)
  }
}

export function importedCounts(db: SqlHandle, empresaId: string): { bank: number; payables: number } {
  return {
    bank: hasTable(db, 'bnk_documents') ? count(db, `SELECT COUNT(*) AS n FROM (${IMPORTED_BANK})`, empresaId) : 0,
    payables: hasTable(db, 'ap_documents') ? count(db, `SELECT COUNT(*) AS n FROM (${IMPORTED_AP})`, empresaId) : 0,
  }
}

// Undoes a previous *import* of Bancos and Cuentas por pagar, and gives its entries
// back to the ledger import. Catalogs stay: they may have been completed by hand.
// Null when there was nothing imported.
export function wipeImportedBanking(db: SqlHandle, empresaId: string): { bank: number; payables: number } | null {
  const found = importedCounts(db, empresaId)
  if (!found.bank && !found.payables) return null
  assertUntouched(db, empresaId)
  const giveBack = db.prepare(
    `UPDATE gl_journal_entries SET source = 'importado', source_ref = legacy_ref
     WHERE empresa_id = ? AND legacy_ref IS NOT NULL AND source = ?`,
  )
  const run = (sql: string) => db.prepare(sql).run(empresaId)
  if (hasTable(db, 'ap_documents')) {
    run('DELETE FROM ap_payment_applications WHERE payment_id IN (SELECT id FROM ap_payments WHERE empresa_id = ?)')
    run('DELETE FROM ap_payments WHERE empresa_id = ?')
    run('DELETE FROM ap_quedan_documents WHERE quedan_id IN (SELECT id FROM ap_quedans WHERE empresa_id = ?)')
    run('DELETE FROM ap_quedans WHERE empresa_id = ?')
    run(`DELETE FROM ap_cost_lines WHERE document_id IN (${IMPORTED_AP})`)
    run('DELETE FROM ap_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL')
    run('DELETE FROM ap_provisions WHERE empresa_id = ?')
    giveBack.run(empresaId, 'cxp')
  }
  if (hasTable(db, 'bnk_documents')) {
    run(`DELETE FROM bnk_document_lines WHERE document_id IN (${IMPORTED_BANK})`)
    run('DELETE FROM bnk_documents WHERE empresa_id = ? AND legacy_key IS NOT NULL')
    giveBack.run(empresaId, 'bancos')
  }
  return found
}
