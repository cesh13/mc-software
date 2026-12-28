import Database from 'better-sqlite3-multiple-ciphers'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { Hono } from 'hono'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { nowIso, type CurrentUser, type Db } from '@accounting/shared/server'
import * as schema from '../db/schema.js'
import { registerCoreServices } from '../core/index.js'
import { initSecrets } from '../core/secrets.js'
import { runJobs } from '../lib/jobs.js'
import { loadModules } from '../lib/module-loader.js'
import { EMPRESA_HEADER, handleError, type PlatformDeps } from '../middleware/module-context.js'
import { createEmpresasRoute } from '../routes/empresas.js'
import { createEmpresaProfileRoute } from '../routes/empresa-profile.js'
import { createAuditRoute } from '../routes/audit.js'
import { createMhCatalogsRoute } from '../routes/mh-catalogs.js'
import { createExportsRoute } from '../routes/exports.js'
import { createFilesRoute } from '../routes/files.js'
import { createMigrationRoute } from '../routes/migration.js'
import { createPermissionsRoute } from '../routes/permissions.js'
import { createBackupsRoute } from '../routes/backups.js'
import { createBackupService } from '../lib/backup/service.js'
import { getDataDir } from '../lib/data-dir.js'
import { createEmpresaSettingsRoute } from '../routes/empresa-settings.js'
import { createEmpresaModulesRoute } from '../routes/empresa-modules.js'
import type { ModuleManifest } from '@accounting/shared'
import { createAccountRoute } from '../routes/account.js'
import { createUsersRoute, type CreateAccount } from '../routes/users.js'

const here = path.dirname(fileURLToPath(import.meta.url))
// Files written by tests never land in the repository.
if (!process.env.ACCOUNTING_DATA_DIR) {
  const dir = mkdtempSync(path.join(tmpdir(), 'mc-test-'))
  process.env.ACCOUNTING_DATA_DIR = dir
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
}

const repoRoot = path.resolve(here, '..', '..', '..', '..')

export type TestRequest = {
  method?: string
  body?: unknown
  // Role of the caller. Default 'owner'.
  role?: string
  userId?: string
  // Active empresa. Default: the seeded one. Pass null to send no header.
  empresaId?: string | null
}

// Raw handle for assertions and fixtures written in SQL.
export type TestSqlite = {
  prepare(sql: string): {
    all(...params: unknown[]): unknown[]
    get(...params: unknown[]): unknown
    run(...params: unknown[]): unknown
  }
  exec(sql: string): unknown
}

// In-memory platform for tests: real migrations, real module routers, no
// encryption and no Better Auth (the caller is taken from test headers).
export async function createTestApp(opts: {
  modules: string[]
  createAccount?: CreateAccount
  // Where backups read and write. Default: the temporary folder of the process.
  dataDir?: string
  // Extra in-memory modules (e.g. fake providers/consumers); installed globally.
  extraManifests?: ModuleManifest[]
}) {
  const raw = new Database(':memory:')
  raw.pragma('foreign_keys=ON')
  const sqlite: TestSqlite = raw
  const db = drizzle(raw, { schema }) as unknown as Db
  migrate(db, { migrationsFolder: path.join(here, '..', 'db', 'migrations') })

  initSecrets('test-key')
  const empresaId = 'empresa-test'
  const now = nowIso()
  db.insert(schema.coreEmpresas)
    .values({ id: empresaId, name: 'Empresa de Prueba', siglas: 'TST', createdAt: now, updatedAt: now })
    .run()

  const deps: PlatformDeps = {
    db: () => db,
    resolveUser: async (headers) => {
      const role = headers.get('x-test-role')
      if (!role) return null
      const id = headers.get('x-test-user') ?? 'user-test'
      return { id, name: 'Usuario de Prueba', email: `${id}@test.local`, role } satisfies CurrentUser
    },
  }

  const app = new Hono()
  app.onError(handleError)
  app.route('/api/empresas', createEmpresasRoute(deps))
  app.route('/api/empresa-profile', createEmpresaProfileRoute(deps))
  app.route('/api/audit', createAuditRoute(deps))
  app.route('/api/mh-catalogs', createMhCatalogsRoute(deps))
  app.route('/api/exports', createExportsRoute(deps))
  app.route('/api/files', createFilesRoute(deps))
  app.route('/api/users', createUsersRoute(deps, { createAccount: opts.createAccount }))
  app.route('/api/account', createAccountRoute(deps, {
    resolveSession: async (h) => {
      const user = await deps.resolveUser(h)
      return user && { user, token: h.get('x-test-session') ?? '' }
    },
  }))
  app.route('/api/permissions', createPermissionsRoute(deps))
  let restarts = 0
  const backup = createBackupService({ db: deps.db, dataDir: opts.dataDir ? () => opts.dataDir! : getDataDir, key: null, restart: () => void restarts++ })
  app.route('/api/migration', createMigrationRoute(deps, backup))
  app.route('/api/backups', createBackupsRoute(deps, backup))
  app.route('/api/empresa-settings', createEmpresaSettingsRoute(deps))
  for (const m of opts.extraManifests ?? []) {
    raw.prepare("insert into modules (id, name, version, is_enabled, is_always_on, installed_at) values (?, ?, ?, 1, ?, 'x')")
      .run(m.id, m.name, m.version, m.alwaysOn ? 1 : 0)
  }
  // Requested modules count as installed (globally enabled), as after /api/modules/:id/enable.
  for (const id of opts.modules) {
    raw.prepare("insert or ignore into modules (id, name, version, is_enabled, is_always_on, installed_at) values (?, ?, '0', 1, 0, 'x')")
      .run(id, id)
  }
  const { loaded, catalog, directory } = await loadModules(app, deps, {
    modulesDir: path.join(repoRoot, 'modules'),
    only: [...opts.modules, ...(opts.extraManifests ?? []).map((m) => m.id)],
    extraManifests: opts.extraManifests,
    registerCore: registerCoreServices,
  })
  app.route('/api/empresa-modules', createEmpresaModulesRoute(deps, catalog))

  async function request(url: string, req: TestRequest = {}) {
    const headers: Record<string, string> = {
      'x-test-role': req.role ?? 'owner',
      'x-test-user': req.userId ?? 'user-test',
    }
    const empresa = req.empresaId === undefined ? empresaId : req.empresaId
    if (empresa) headers[EMPRESA_HEADER] = empresa
    if (req.body !== undefined) headers['content-type'] = 'application/json'
    const res = await app.request(url, {
      method: req.method ?? (req.body === undefined ? 'GET' : 'POST'),
      headers,
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
    })
    const text = await res.text()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let json: any = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = text
    }
    return { status: res.status, json }
  }

  // One round of the background jobs, for every active empresa.
  const jobs = (only?: string) => runJobs({ db: deps.db, catalog, directory }, only)

  return { app, db, sqlite, empresaId, loaded, catalog, directory, request, jobs, backup, restarts: () => restarts }
}
