import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3-multiple-ciphers'
import { allFindings, type MigrationRun } from '@accounting/shared'
import { createTestApp } from '../src/testing/test-app.js'
import { writeContac } from './legacy-import/fixture.js'
import { writeMcerp } from './legacy-import/parties-fixture.js'

type App = Awaited<ReturnType<typeof createTestApp>>

async function setup() {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'mc-data-'))
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties'], dataDir })
  const root = mkdtempSync(path.join(tmpdir(), 'mcerp-ui-'))
  writeContac(path.join(root, 'CONTAC'))
  writeMcerp(root)
  writeFileSync(path.join(root, 'CONTAC', 'dbf', 'DBF.rar'), 'x')
  return { t, root, dataDir, done: () => [root, dataDir].forEach((d) => rmSync(d, { recursive: true, force: true })) }
}

async function waitRun(t: App, id: string): Promise<MigrationRun> {
  for (let i = 0; i < 200; i++) {
    const r = await t.request(`/api/migration/runs/${id}`)
    if (r.json.status !== 'running') return r.json
    await new Promise((res) => setTimeout(res, 25))
  }
  throw new Error('trial did not finish')
}

const count = (t: App, sql: string) => (t.sqlite.prepare(sql).get() as { n: number }).n

test('inspect: modules, tables, archives and copy findings, read-only', async () => {
  const s = await setup()
  try {
    const res = await s.t.request('/api/migration/inspect', { body: { root: s.root } })
    assert.equal(res.status, 200)
    const contac = res.json.modules.find((m: { id: string }) => m.id === 'CONTAC')
    assert.ok(contac.folder)
    const partidas = contac.tables.find((x: { table: string }) => x.table === 'PARTIDAS')
    assert.equal(partidas.found, true)
    assert.ok(partidas.live > 0)
    assert.deepEqual(res.json.archives, [path.join('CONTAC', 'dbf', 'DBF.rar')])
    const keys = res.json.findings.map((f: { key: string }) => f.key)
    assert.ok(keys.includes('copia:archivo_comprimido'))
    assert.ok(keys.includes('copia:modulo_ausente'))
    const bad = await s.t.request('/api/migration/inspect', { body: { root: path.join(s.root, 'nope') } })
    assert.equal(bad.status, 400)
    assert.equal(bad.json.code, 'invalid_root')
  } finally {
    s.done()
  }
})

test('trial run imports into a copy: counts and findings, the real database is untouched', async () => {
  const s = await setup()
  try {
    const before = count(s.t, 'select count(*) as n from core_empresas')
    const start = await s.t.request('/api/migration/runs', { body: { root: s.root, importers: ['contac', 'parties'] } })
    assert.equal(start.status, 202)
    assert.equal(start.json.status, 'running')
    const run = await waitRun(s.t, start.json.id)
    assert.equal(run.status, 'ok', run.error ?? '')
    const contac = run.results.find((r) => r.importer === 'contac')!
    const parties = run.results.find((r) => r.importer === 'parties')!
    assert.equal(contac.counts['gl_journal_entries'], 5)
    assert.ok(parties.counts['partiesCreated']! > 0)
    assert.ok(parties.findings.some((f) => f.key === 'parties:nombre_distinto'))
    assert.ok(run.inspection?.modules.length)
    // Nothing reached the real database.
    assert.equal(count(s.t, 'select count(*) as n from core_empresas'), before)
    assert.equal(count(s.t, 'select count(*) as n from gl_journal_entries'), 0)
    assert.equal(count(s.t, 'select count(*) as n from pty_parties'), 0)
    const list = await s.t.request('/api/migration/runs')
    assert.equal(list.json[0].id, run.id)
    assert.ok(list.json[0].findings.decidir > 0)
  } finally {
    s.done()
  }
})

test('a failing importer stops its dependents; unknown importers are refused', async () => {
  const s = await setup()
  try {
    rmSync(path.join(s.root, 'CONTAC', 'dbf', 'partidas.DBF'), { force: true })
    rmSync(path.join(s.root, 'CONTAC', 'dbf', 'PARTIDAS.DBF'), { force: true })
    const start = await s.t.request('/api/migration/runs', { body: { root: s.root, importers: ['contac', 'parties'] } })
    const run = await waitRun(s.t, start.json.id)
    assert.equal(run.status, 'failed')
    assert.match(run.results.find((r) => r.importer === 'parties')!.error ?? '', /Contabilidad falló/)
    const unknown = await s.t.request('/api/migration/runs', { body: { root: s.root, importers: ['nope'] } })
    assert.equal(unknown.status, 400)
  } finally {
    s.done()
  }
})

test('decisions are kept by key; only owners (core.migration.run) reach the screen', async () => {
  const s = await setup()
  try {
    const put = await s.t.request('/api/migration/decisions', {
      method: 'PUT', body: { key: 'parties:nombre_distinto', decision: 'pendiente', note: 'Revisar con contabilidad' },
    })
    assert.equal(put.status, 200)
    await s.t.request('/api/migration/decisions', { method: 'PUT', body: { key: 'parties:nombre_distinto', decision: 'aceptar' } })
    const all = await s.t.request('/api/migration/decisions')
    assert.equal(all.json.length, 1)
    assert.equal(all.json[0].decision, 'aceptar')
    s.t.sqlite.prepare("insert into user (id, name, email, role, created_at, updated_at) values ('s1','S','s@x.com','supervisor','x','x')").run()
    assert.equal((await s.t.request('/api/migration/importers', { role: 'supervisor', userId: 's1' })).status, 403)
    assert.equal(count(s.t, "select count(*) as n from core_audit_log where action = 'decidir-hallazgo'"), 2)
  } finally {
    s.done()
  }
})

async function acceptedTrial(s: Awaited<ReturnType<typeof setup>>) {
  const start = await s.t.request('/api/migration/runs', { body: { root: s.root, importers: ['contac', 'parties'] } })
  const trial = await waitRun(s.t, start.json.id)
  const keys = [...new Set(allFindings(trial).filter((f) => f.severity !== 'info').map((f) => f.key))]
  const accept = (key: string) => s.t.request('/api/migration/decisions', { method: 'PUT', body: { key, decision: 'aceptar' } })
  return { trial, keys, accept, apply: () => s.t.request(`/api/migration/runs/${trial.id}/apply`, { method: 'POST' }) }
}

test('apply: refused until every finding is accepted; then backup and import, once', async () => {
  const s = await setup()
  try {
    const { trial, keys, accept, apply } = await acceptedTrial(s)
    assert.ok(keys.length > 1)
    // Tables missing from modules that are not imported now do not block.
    assert.ok(allFindings(trial).some((f) => f.key === 'copia:tabla_faltante_otro_modulo' && f.severity === 'info'))
    assert.equal((await apply()).json.code, 'findings_pending')
    for (const k of keys) await accept(k)
    const start = await apply()
    assert.equal(start.status, 202)
    const run = await waitRun(s.t, start.json.id)
    assert.equal(run.status, 'ok', run.error ?? '')
    assert.equal(run.mode, 'aplicar')
    assert.equal(run.trialId, trial.id)
    assert.equal(count(s.t, 'select count(*) as n from gl_journal_entries'), 5)
    assert.ok(count(s.t, 'select count(*) as n from pty_parties') > 0)
    assert.deepEqual(run.results.map((r) => r.counts), trial.results.map((r) => r.counts))
    // The backup was made before anything was written.
    const backup = s.t.backup.status().backups.find((b) => b.id === run.backupId)!
    assert.equal(backup.kind, 'migracion')
    const copy = new Database(path.join(s.dataDir, 'backups', `${backup.id}.db`), { readonly: true })
    assert.equal((copy.prepare('select count(*) as n from gl_journal_entries').get() as { n: number }).n, 0)
    copy.close()
    assert.equal((await apply()).json.code, 'already_applied')
    assert.equal((await s.t.request(`/api/migration/runs/${run.id}/apply`, { method: 'POST' })).status, 404)
  } finally {
    s.done()
  }
})

test('apply: an importer that fails or a backup that cannot be made leaves the data as it was', async () => {
  const s = await setup()
  try {
    const { keys, accept, apply } = await acceptedTrial(s)
    for (const k of keys) await accept(k)
    const untouched = () => {
      assert.equal(count(s.t, 'select count(*) as n from gl_journal_entries'), 0)
      assert.equal(count(s.t, 'select count(*) as n from core_empresas'), 1)
    }
    // Accounting goes in and then the parties importer breaks.
    s.t.sqlite.exec("create trigger boom before insert on pty_parties begin select raise(abort, 'falla de prueba'); end")
    const broken = await waitRun(s.t, (await apply()).json.id)
    assert.equal(broken.status, 'failed')
    assert.match(broken.error ?? '', /No se aplicó nada.*falla de prueba/)
    untouched()
    s.t.sqlite.exec('drop trigger boom')
    rmSync(path.join(s.dataDir, 'backups'), { recursive: true })
    writeFileSync(path.join(s.dataDir, 'backups'), 'x')
    const noBackup = await waitRun(s.t, (await apply()).json.id)
    assert.match(noBackup.error ?? '', /respaldo/)
    untouched()
    rmSync(path.join(s.dataDir, 'backups'))
    assert.equal((await waitRun(s.t, (await apply()).json.id)).status, 'ok')
  } finally {
    s.done()
  }
})
