import { ImportRefusedError } from '../common/refused.js'
import type { SqlHandle } from '../contac/types.js'
import type { LegacyRef } from './types.js'

// First character of the code of a party waiting to be written again; no real code has it.
export const PARKED = '~'

// Parties of the import being replaced: their ids, by legacy key, and those still waiting.
export type Previous = { byRef: Map<string, string>; parked: Set<string> }
export const noPrevious = (): Previous => ({ byRef: new Map(), parked: new Set() })

// Sets aside the previous *import* so it can be repeated. The rows stay, without their
// data, because documents of other modules point to them: the new load writes each party
// over its old row. Parties captured in the platform (they have a 'crear' audit row) are
// not touched; if the import had joined legacy rows to them, those refs go.
export function parkImported(db: SqlHandle, empresaId: string, now: string): { previous: Previous; deleted: number; detached: number } {
  const detached = db
    .prepare(
      `UPDATE pty_parties SET legacy_refs = NULL, updated_at = ?
       WHERE empresa_id = ? AND legacy_refs IS NOT NULL AND id IN (
         SELECT entity_id FROM core_audit_log WHERE module = 'parties' AND action = 'crear' AND entity = 'tercero')`,
    )
    .run(now, empresaId) as { changes: number }
  const previous = noPrevious()
  const rows = db.prepare('SELECT id, legacy_refs FROM pty_parties WHERE empresa_id = ? AND legacy_refs IS NOT NULL')
    .all(empresaId) as { id: string; legacy_refs: string }[]
  const park = db.prepare('UPDATE pty_parties SET code = ? || id, nrc = NULL, nit = NULL, dui = NULL, legacy_refs = NULL WHERE id = ?')
  for (const r of rows) {
    for (const ref of JSON.parse(r.legacy_refs) as LegacyRef[]) previous.byRef.set(`${ref.table}|${ref.key}`, r.id)
    previous.parked.add(r.id)
    park.run(PARKED, r.id)
  }
  return { previous, deleted: rows.length, detached: detached.changes }
}

// The one place parties are physically deleted: those of the previous import that the
// legacy data no longer has. Refused when a document still uses one.
export function removeParked(db: SqlHandle, previous: Previous): void {
  const remove = db.prepare('DELETE FROM pty_parties WHERE id = ?')
  let used = 0
  for (const id of previous.parked) {
    try {
      remove.run(id)
    } catch (err) {
      if (!/FOREIGN KEY/.test((err as Error).message)) throw err
      used++
    }
  }
  if (used) {
    throw new ImportRefusedError(`${used} clientes o proveedores ya no están en los datos de origen y tienen documentos aquí; no se puede reemplazar la importación.`)
  }
}
