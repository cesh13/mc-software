import type Database from 'better-sqlite3-multiple-ciphers'
import { eq } from 'drizzle-orm'
import { inspectLegacyRoot, runImporters, type SqlHandle } from '@accounting/legacy-import'
import { applyBlockers, type Finding, type FindingDecisionValue, type ImporterResult, type InspectionResult } from '@accounting/shared'
import { nowIso, type Db } from '@accounting/shared/server'
import { coreMigrationDecisions as dec, coreMigrationRuns as runs } from '../db/schema.js'
import { writeAudit } from './audit.js'
import type { BackupService } from './backup/service.js'
import type { TrialRequest } from './migration-run.js'

export type ApplyRequest = TrialRequest & { userName: string }

export const decisionsOf = (db: Db): Map<string, FindingDecisionValue> =>
  new Map(db.select().from(dec).all().map((d) => [d.key, d.decision as FindingDecisionValue]))

const names = (list: Finding[]): string =>
  list.slice(0, 5).map((f) => f.title).join('; ') + (list.length > 5 ? ` y ${list.length - 5} más` : '')

// Imports into the real database: backup first, then every importer in a single
// transaction. The server answers nobody else while it runs (one process, and
// the driver is synchronous), so nobody sees or touches half-imported data. Any
// error, or a finding that was not in the accepted trial, undoes all of it.
export async function executeApply(db: Db, backup: BackupService, req: ApplyRequest): Promise<void> {
  let inspection: InspectionResult | null = null
  let results: ImporterResult[] = []
  const finish = (values: Partial<typeof runs.$inferInsert>): void => {
    db.update(runs).set({
      ...values, finishedAt: nowIso(), inspection: inspection && JSON.stringify(inspection), results: JSON.stringify(results),
    }).where(eq(runs.id, req.id)).run()
  }
  try {
    const copy = await backup.create('migracion', { id: req.userId, name: req.userName })
    db.update(runs).set({ backupId: copy.id }).where(eq(runs.id, req.id)).run()
    inspection = inspectLegacyRoot(req.root, req.importers)
    const raw = (db as unknown as { $client: Database.Database }).$client
    raw.transaction(() => {
      results = runImporters(raw as unknown as SqlHandle, req.importers, {
        root: req.root, siglas: req.siglas, replace: req.replace, userId: req.userId,
      })
      const pending = applyBlockers([...inspection!.findings, ...results.flatMap((r) => r.findings)], decisionsOf(db))
      if (pending.length) throw new Error(`Hay hallazgos sin aceptar que la prueba no tenía: ${names(pending)}. Repita la prueba.`)
      const failed = results.find((r) => !r.ok)
      if (failed) throw new Error(`${failed.importer}: ${failed.error ?? 'no terminó bien'}`)
      writeAudit(db, { userId: req.userId, empresaId: null }, {
        module: 'core', action: 'aplicar-migracion', entity: 'migration_run', entityId: req.id,
        detail: { root: req.root, importers: req.importers, backupId: copy.id, counts: results.map((r) => ({ importer: r.importer, ...r.counts })) },
      })
    })()
    finish({ status: 'ok', error: null })
  } catch (err) {
    finish({ status: 'failed', error: `No se aplicó nada. ${(err as Error).message}` })
  }
}
