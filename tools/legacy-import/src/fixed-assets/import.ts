import path from 'node:path'
import { resolveEmpresa } from '../common/empresa.js'
import { reattributeEntries } from '../common/reattribute.js'
import { ImportRefusedError } from '../contac/empresa.js'
import { newId } from '../contac/context.js'
import type { SqlHandle } from '../contac/types.js'
import { importAssets } from './assets.js'
import { checkNewerLedger } from './ledger.js'
import { importRuns } from './runs.js'
import { loadFixedAssets } from './source.js'
import { newFixedAssetsReport, type FaCtx, type FixedAssetsImportOptions, type FixedAssetsImportReport } from './types.js'

const CATALOGS = { fa_categories: 'category_id', fa_locations: 'location_id', fa_custodians: 'custodian_id' } as const

// The one place fixed-asset rows are physically deleted: a previous *import*, so it can be
// repeated. Refused once the platform has worked on top of it.
function wipeImported(ctx: FaCtx, siglas: string): { assets: number; runs: number } {
  const one = (sql: string) => (ctx.db.prepare(sql).get(ctx.empresaId) as { n: number }).n
  if (one('SELECT count(*) AS n FROM fa_depreciation_runs WHERE empresa_id = ? AND legacy_key IS NULL') > 0) {
    throw new ImportRefusedError(`La empresa ${siglas} ya generó depreciaciones en este sistema; no se puede reemplazar la importación.`)
  }
  const mine = `SELECT id FROM fa_depreciation_runs WHERE empresa_id = ? AND legacy_key IS NOT NULL`
  ctx.db.prepare(
    `UPDATE gl_journal_entries SET source = 'importado', source_ref = legacy_ref, origin_confidence = NULL, updated_at = ?
     WHERE empresa_id = ? AND source = 'activo_fijo' AND source_ref IN (${mine})`,
  ).run(ctx.now, ctx.empresaId, ctx.empresaId)
  ctx.db.prepare(`DELETE FROM fa_depreciation_lines WHERE run_id IN (${mine})`).run(ctx.empresaId)
  const runs = ctx.db.prepare('DELETE FROM fa_depreciation_runs WHERE empresa_id = ? AND legacy_key IS NOT NULL').run(ctx.empresaId) as { changes: number }
  const assets = ctx.db.prepare('DELETE FROM fa_assets WHERE empresa_id = ? AND legacy_key IS NOT NULL').run(ctx.empresaId) as { changes: number }
  for (const [table, column] of Object.entries(CATALOGS)) {
    // An imported catalog row used by an asset captured here stays.
    ctx.db.prepare(
      `DELETE FROM ${table} WHERE empresa_id = ? AND legacy_key IS NOT NULL
         AND id NOT IN (SELECT ${column} FROM fa_assets WHERE ${column} IS NOT NULL)`,
    ).run(ctx.empresaId)
  }
  return { assets: assets.changes, runs: runs.changes }
}

// Imports AFIJO64 (assets, catalogs and monthly depreciation) after CONTAC, in one
// transaction, and hands the matching entries over to this module. The API must be stopped.
export function importFixedAssets(db: SqlHandle, options: FixedAssetsImportOptions): FixedAssetsImportReport {
  const installed = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'fa_assets'").get()
  if (!installed) throw new Error('Active el módulo Activo fijo y reinicie el servicio antes de importar.')
  const report = newFixedAssetsReport()
  const src = loadFixedAssets(path.resolve(options.sourceRoot), report)
  db.transaction(() => {
    const empresa = resolveEmpresa(db, options)
    report.empresa = { id: empresa.id, siglas: empresa.siglas }
    const ctx: FaCtx = {
      db, report, empresaId: empresa.id, userId: options.userId ?? 'importador', now: options.now ?? new Date().toISOString(),
    }
    if (options.replace) report.replaced = wipeImported(ctx, empresa.siglas)
    const used = db.prepare('SELECT count(*) AS n FROM fa_depreciation_runs WHERE empresa_id = ?').get(empresa.id) as { n: number }
    const imported = db.prepare('SELECT count(*) AS n FROM fa_assets WHERE empresa_id = ? AND legacy_key IS NOT NULL').get(empresa.id) as { n: number }
    if (used.n > 0 || imported.n > 0) {
      throw new ImportRefusedError(`La empresa ${empresa.siglas} ya tiene activos importados o depreciaciones generadas.`)
    }
    const assets = importAssets(ctx, src)
    const links = importRuns(ctx, src, assets)
    checkNewerLedger(ctx, new Set(assets.keys()))
    if (links.length) report.reattributed = reattributeEntries(db, empresa.id, links, { userId: ctx.userId, now: ctx.now })
    db.prepare(
      `INSERT INTO core_audit_log (id, empresa_id, user_id, at, module, action, entity, entity_id, detail)
       VALUES (?, ?, ?, ?, 'legacy-import', 'importar', 'fixed_assets', ?, ?)`,
    ).run(newId(), empresa.id, ctx.userId, ctx.now, empresa.id, JSON.stringify({
      counts: report.counts, replaced: report.replaced,
      issues: Object.fromEntries(Object.entries(report.issues).filter(([, v]) => v.length).map(([k, v]) => [k, v.length])),
    }))
  })()
  return report
}
