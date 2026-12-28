import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { getCipherKey } from './db/cipher.js'
import { openDatabase } from './db/client.js'
import { runPlatformMigrations } from './db/migrate.js'
import { PUBLIC_AUTH_PATHS, initAuth, getAuth } from './lib/auth.js'
import { startJobs } from './lib/jobs.js'
import { registerCoreServices } from './core/index.js'
import { loadModules } from './lib/module-loader.js'
import type { ModuleManifest } from '@accounting/shared'
import { handleError, type PlatformDeps } from './middleware/module-context.js'
import { currentSession, sessionUser } from './middleware/auth.js'
import { getDb } from './db/client.js'
import { createEmpresasRoute } from './routes/empresas.js'
import { createEmpresaProfileRoute } from './routes/empresa-profile.js'
import { createAuditRoute } from './routes/audit.js'
import { createMhCatalogsRoute } from './routes/mh-catalogs.js'
import { createExportsRoute } from './routes/exports.js'
import { createFilesRoute } from './routes/files.js'
import type { Db } from '@accounting/shared/server'
import { createBackupService } from './lib/backup/service.js'
import { appliedRestore, applyPendingRestore, settleRestore } from './lib/backup/swap.js'
import { getDataDir } from './lib/data-dir.js'
import { maintenanceGuard } from './lib/maintenance.js'
import { closeInterruptedRuns } from './lib/migration-run.js'
import { getSettings } from './lib/settings.js'
import { createBackupsRoute } from './routes/backups.js'
import setup from './routes/setup.js'
import modulesRoute from './routes/modules.js'
import { createMigrationRoute } from './routes/migration.js'
import { createPermissionsRoute } from './routes/permissions.js'
import { createEmpresaSettingsRoute } from './routes/empresa-settings.js'
import { createEmpresaModulesRoute } from './routes/empresa-modules.js'
import { createAccountRoute } from './routes/account.js'
import { createUsersRoute } from './routes/users.js'
import appSettings from './routes/app-settings.js'

// Exit code of a stop that expects to be started again.
const RESTART_CODE = 75

/**
 * Boots the API. `manifests` is passed by the production bundle (modules are
 * compiled in); when omitted, modules are discovered on disk (dev and tests).
 */
export async function start(opts: { manifests?: ModuleManifest[] } = {}) {
  // 1. Put a restored backup in place, if one is waiting, and open the encrypted DB
  const restore = applyPendingRestore(getDataDir())
  await openDatabase()

  // 2. Run platform migrations (platform tables always first)
  await runPlatformMigrations()

  // 3. Initialize auth (needs open DB)
  initAuth(getDb() as unknown as Db)

  const app = new Hono()
  app.onError(handleError)
  const deps: PlatformDeps = { db: () => getDb() as unknown as Db, resolveUser: sessionUser }
  closeInterruptedRuns(deps.db())
  // Assigned when the server listens; the desktop shell starts it again after it exits.
  let stop: (code: number) => void = (code) => process.exit(code)
  const backup = createBackupService({
    db: deps.db, dataDir: getDataDir, key: await getCipherKey(),
    restart: () => void setTimeout(() => stop(RESTART_CODE), 500), // lets the answer go out first
  })
  const startedAt = new Date().toISOString()

  // Allow any LAN origin to reach the API (clients connect by IP/hostname).
  // Echo back whatever Origin is sent — required so credentials work on any
  // LAN address without hardcoding IPs. A wildcard '*' + credentials is
  // forbidden by the CORS spec and silently breaks cookie-based auth.
  app.use('*', cors({ origin: (o) => o, credentials: true }))

  app.use('/api/*', maintenanceGuard)

  // 4. Platform routes
  app.get('/health', (c) => c.json({
    ok: true, ts: new Date().toISOString(), startedAt, version: process.env.MC_APP_VERSION ?? null, backup: backup.health(),
  }))
  app.route('/api/setup', setup)
  app.route('/api/modules', modulesRoute)
  app.route('/api/users', createUsersRoute(deps))
  app.route('/api/account', createAccountRoute(deps, { resolveSession: currentSession }))
  app.route('/api/permissions', createPermissionsRoute(deps))
  app.route('/api/migration', createMigrationRoute(deps, backup))
  app.route('/api/backups', createBackupsRoute(deps, backup))
  app.route('/api/empresa-settings', createEmpresaSettingsRoute(deps))
  app.route('/api/settings', appSettings)
  app.route('/api/empresas', createEmpresasRoute(deps))
  app.route('/api/empresa-profile', createEmpresaProfileRoute(deps))
  app.route('/api/audit', createAuditRoute(deps))
  app.route('/api/mh-catalogs', createMhCatalogsRoute(deps))
  app.route('/api/exports', createExportsRoute(deps))
  app.route('/api/files', createFilesRoute(deps))

  // Better Auth handles sign-in, sign-out and the session itself
  app.on(['GET', 'POST'], '/api/auth/*', (c) =>
    PUBLIC_AUTH_PATHS.has(c.req.path) ? getAuth().handler(c.req.raw) : c.json({ error: 'No disponible.' }, 404))

  // 5. Load enabled modules (their migrations → routes) in dependency order
  const { loaded, catalog, directory } = await loadModules(app, deps, { manifests: opts.manifests, registerCore: registerCoreServices })
  app.route('/api/empresa-modules', createEmpresaModulesRoute(deps, catalog))
  console.log(`Modules loaded: ${loaded.join(', ') || 'none'}`)

  // The restored database started and migrated: it stays.
  const restored = appliedRestore(getDataDir())
  if (restored) {
    backup.finishRestore(restored)
    settleRestore(getDataDir())
    console.log(`Backup ${restored.backupId} restored`)
  } else if (restore === 'reverted') {
    backup.reportError('El respaldo restaurado no pudo iniciar; se volvió a los datos que había antes.')
  }

  // 6. Serve built Next.js static files
  // In production the tray app sets ACCOUNTING_UI_DIR.
  // In dev, Next.js runs separately on its own port.
  const uiDir = process.env.ACCOUNTING_UI_DIR
  if (uiDir) {
    app.use('*', serveStatic({ root: uiDir }))
    // Fallback: serve index.html for SPA navigation
    app.use('*', serveStatic({ path: `${uiDir}/index.html` }))
  }

  // 7. Listen
  const port = Number(process.env.PORT ?? (await getSettings('port')) ?? 3001)
  const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
    console.log(`Accounting Platform API running on http://0.0.0.0:${info.port}`)
  })

  const backupTimer = setInterval(() => void backup.tick(), 60_000)

  // Graceful stop when the desktop shell asks (IPC) or disappears (disconnect).
  const stopJobs = startJobs({ db: deps.db, catalog, directory })
  const shutdown = (code = 0) => {
    stopJobs()
    clearInterval(backupTimer)
    server.close()
    try {
      ;(getDb() as unknown as { $client: { close(): void } }).$client.close()
    } catch {
      // already closed
    }
    process.exit(code)
  }
  stop = shutdown
  process.on('message', (m) => m === 'shutdown' && shutdown())
  process.on('disconnect', () => shutdown())
}

