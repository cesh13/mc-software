import path from 'node:path'
import { resolveEmpresa } from '../common/empresa.js'
import { newId } from '../contac/context.js'
import type { SqlHandle } from '../contac/types.js'
import { groupParties } from './merge.js'
import { loadParties } from './sources.js'
import { newPartiesReport, type PartiesImportOptions, type PartiesImportReport } from './types.js'
import { noPrevious, parkImported, removeParked } from './replace.js'
import { loadExisting, refKey, writeGroups } from './write.js'

// Imports customers and suppliers from the legacy masters (CCCLI01, PROVEDOR ×2,
// CONTRIBU ×2, CLIENTES ×2) into pty_parties, in one transaction. Idempotent by
// legacy key: rows already imported are skipped; `replace` wipes the previous
// import of this empresa first. SQL is written directly (run with the API stopped).
export function importParties(db: SqlHandle, options: PartiesImportOptions): PartiesImportReport {
  const report = newPartiesReport()
  const rows = loadParties(path.resolve(options.sourceRoot), report)
  const now = options.now ?? new Date().toISOString()
  const userId = options.userId ?? 'importador'

  db.transaction(() => {
    const empresa = resolveEmpresa(db, options)
    report.empresa = { id: empresa.id, siglas: empresa.siglas }
    let previous = noPrevious()
    if (options.replace) {
      const { previous: old, ...replaced } = parkImported(db, empresa.id, now)
      previous = old
      report.replaced = replaced
    }
    const existing = loadExisting(db, empresa.id)
    const fresh = rows.filter((r) => !existing.refs.has(refKey(r.ref)))
    report.rowsAlreadyImported = rows.length - fresh.length
    const groups = groupParties(fresh, report)
    writeGroups({ db, empresaId: empresa.id, now, existing, report, previous }, groups)
    removeParked(db, previous)
    db.prepare(
      `INSERT INTO core_audit_log (id, empresa_id, user_id, at, module, action, entity, entity_id, detail)
       VALUES (?, ?, ?, ?, 'legacy-import', 'importar', 'parties', ?, ?)`,
    ).run(newId(), empresa.id, userId, now, empresa.id, JSON.stringify({
      counts: report.counts, merges: report.mergesSummary, conflicts: report.conflictsSummary, replaced: report.replaced,
    }))
  })()
  return report
}
