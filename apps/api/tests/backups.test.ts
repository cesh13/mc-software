import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3-multiple-ciphers'
import type { Backup } from '@accounting/shared'
import { openEncrypted } from '../src/lib/backup/open.js'
import { expired, isDue, lastSlot, backupId } from '../src/lib/backup/schedule.js'
import { appliedRestore, applyPendingRestore, settleRestore } from '../src/lib/backup/swap.js'
import { setMaintenance } from '../src/lib/maintenance.js'
import { createTestApp } from '../src/testing/test-app.js'

async function setup() {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'mc-backup-'))
  const t = await createTestApp({ modules: [], dataDir })
  const attach = (name: string, text: string) => {
    mkdirSync(path.join(dataDir, 'files', 'e1', '2026'), { recursive: true })
    writeFileSync(path.join(dataDir, 'files', 'e1', '2026', name), text)
  }
  return { t, dataDir, dir: path.join(dataDir, 'backups'), attach, done: () => { setMaintenance(null); rmSync(dataDir, { recursive: true, force: true }) } }
}
const names = (file: string) => {
  const db = new Database(file, { readonly: true })
  try { return (db.prepare('select name from core_empresas order by name').all() as { name: string }[]).map((r) => r.name) } finally { db.close() }
}
const backupAt = (at: string): Backup => ({ id: backupId(at), at, kind: 'auto', by: null, size: 1, files: 0, appVersion: null, sameKey: true })

test('a backup is a complete copy with its attachments, each copied once', async () => {
  const s = await setup()
  try {
    s.attach('a.bin', 'uno')
    const made = await s.t.request('/api/backups', { method: 'POST' })
    assert.equal(made.status, 201)
    assert.match(made.json.id, /^MC-\d{8}-\d{6}$/)
    assert.equal(made.json.files, 1)
    assert.deepEqual(names(path.join(s.dir, `${made.json.id}.db`)), ['Empresa de Prueba'])
    assert.equal(readFileSync(path.join(s.dir, 'files', 'e1', '2026', 'a.bin'), 'utf8'), 'uno')
    s.attach('b.bin', 'dos')
    // Two in the same second get different names.
    const again = await s.t.request('/api/backups', { method: 'POST' })
    assert.equal(again.json.files, 2)
    assert.notEqual(again.json.id, made.json.id)
    const status = (await s.t.request('/api/backups')).json
    assert.equal(status.backups.length, 2)
    assert.equal(status.sameDisk, true)
    assert.equal(status.lastError, null)
    assert.ok(readdirSync(s.dir).every((f) => !f.endsWith('.tmp')))
  } finally { s.done() }
})

test('restore: safety copy, staged swap at the next start, settings kept and sessions closed', async () => {
  const s = await setup()
  try {
    s.attach('a.bin', 'uno')
    const { json: first } = await s.t.request('/api/backups', { method: 'POST' })
    s.t.sqlite.exec("update core_empresas set name = 'Cambiada'")
    await s.t.request('/api/backups/settings', { method: 'PUT', body: { enabled: true, time: '18:30', folder: '', keepDays: 5, keepMonths: 1 } })
    rmSync(path.join(s.dataDir, 'files'), { recursive: true })
    const res = await s.t.request(`/api/backups/${first.id}/restore`, { method: 'POST' })
    assert.equal(res.status, 202)
    assert.equal(s.t.restarts(), 1)
    // The missing attachment is back, and the data of before the restore is saved.
    assert.ok(existsSync(path.join(s.dataDir, 'files', 'e1', '2026', 'a.bin')))
    const { backups } = (await s.t.request('/api/backups')).json
    assert.equal(backups[0].kind, 'restauracion')
    assert.deepEqual(names(path.join(s.dir, `${backups[0].id}.db`)), ['Cambiada'])

    // The next start.
    const main = path.join(s.dataDir, 'accounting.db')
    new Database(main).exec('create table old(a)').close()
    assert.equal(applyPendingRestore(s.dataDir), 'applied')
    assert.deepEqual(names(main), ['Empresa de Prueba'])
    const request = appliedRestore(s.dataDir)!
    assert.equal(request.backupId, first.id)
    assert.equal(request.settings.time, '18:30')
    s.t.sqlite.exec("insert into user (id, name, email, role, created_at, updated_at) values ('u','U','u@x.com','owner','x','x')")
    s.t.sqlite.exec("insert into session (id, expires_at, token, created_at, updated_at, user_id) values ('s', 9999999999, 't', 1, 1, 'u')")
    s.t.backup.finishRestore(request)
    settleRestore(s.dataDir)
    assert.equal((s.t.sqlite.prepare('select count(*) as n from session').get() as { n: number }).n, 0)
    assert.equal((s.t.sqlite.prepare("select count(*) as n from core_audit_log where action = 'restaurar-respaldo'").get() as { n: number }).n, 1)
    assert.equal(applyPendingRestore(s.dataDir), 'none')
  } finally { s.done() }
})

test('a restored database that does not start gives way to the previous one', async () => {
  const s = await setup()
  try {
    const { json: first } = await s.t.request('/api/backups', { method: 'POST' })
    const main = path.join(s.dataDir, 'accounting.db')
    new Database(main).exec("create table core_empresas(name); insert into core_empresas values ('La de antes')").close()
    await s.t.request(`/api/backups/${first.id}/restore`, { method: 'POST' })
    assert.equal(applyPendingRestore(s.dataDir), 'applied')
    assert.equal(applyPendingRestore(s.dataDir), 'reverted')
    assert.deepEqual(names(main), ['La de antes'])
    assert.equal(applyPendingRestore(s.dataDir), 'none')
  } finally { s.done() }
})

test('damaged, foreign, newer and unknown copies are refused and nothing is left waiting', async () => {
  const s = await setup()
  try {
    const { json: b } = await s.t.request('/api/backups', { method: 'POST' })
    const restore = (id = b.id) => s.t.request(`/api/backups/${id}/restore`, { method: 'POST' })
    const card = path.join(s.dir, `${b.id}.json`)
    const good = readFileSync(card, 'utf8')
    writeFileSync(card, JSON.stringify({ ...JSON.parse(good), sha256: 'x' }))
    assert.equal((await restore()).json.code, 'backup_damaged')
    writeFileSync(card, JSON.stringify({ ...JSON.parse(good), keyId: 'otra' }))
    assert.equal((await s.t.request('/api/backups')).json.backups[0].sameKey, false)
    assert.equal((await restore()).json.code, 'backup_other_key')
    writeFileSync(card, good)
    s.t.sqlite.exec('create table keep as select * from __drizzle_migrations')
    s.t.sqlite.exec('delete from __drizzle_migrations where rowid = (select max(rowid) from __drizzle_migrations)')
    assert.equal((await restore()).json.code, 'backup_newer')
    assert.equal((await restore('MC-20200101-000000')).status, 404)
    assert.equal((await restore('..%2F..%2Fx')).status, 404)
    assert.equal(s.t.restarts(), 0)
    assert.equal(applyPendingRestore(s.dataDir), 'none')
  } finally { s.done() }
})

test('settings are checked, failures are remembered, and only the owner gets in', async () => {
  const s = await setup()
  try {
    const put = (body: object) => s.t.request('/api/backups/settings', { method: 'PUT', body: { enabled: true, time: '12:00', folder: '', keepDays: 30, keepMonths: 12, ...body } })
    assert.equal((await put({ time: '25:00' })).status, 400)
    assert.equal((await put({ folder: 'respaldos' })).json.code, 'backup_folder')
    const other = path.join(s.dataDir, 'usb')
    assert.equal((await put({ folder: other })).status, 200)
    rmSync(other, { recursive: true })
    writeFileSync(other, 'no es una carpeta')
    const failed = await s.t.request('/api/backups', { method: 'POST' })
    assert.equal(failed.json.code, 'backup_failed')
    assert.match(s.t.backup.health().lastError ?? '', /carpeta de respaldos/)
    s.t.sqlite.prepare("insert into user (id, name, email, role, created_at, updated_at) values ('s1','S','s@x.com','supervisor','x','x')").run()
    assert.equal((await s.t.request('/api/backups', { role: 'supervisor', userId: 's1' })).status, 403)
  } finally { s.done() }
})

test('daily schedule: due once per slot, caught up when late, retried after a failure', async () => {
  const s = { enabled: true, time: '12:00', folder: '', keepDays: 30, keepMonths: 12 }
  const noon = '2026-12-24T18:00:00.000Z' // 12:00 in El Salvador
  assert.equal(new Date(lastSlot('12:00', new Date('2026-12-24T18:05:00Z'))).toISOString(), noon)
  assert.equal(new Date(lastSlot('12:00', new Date('2026-12-25T02:00:00Z'))).toISOString(), noon)
  const at = new Date('2026-12-25T14:00:00Z') // next morning, the PC was off at noon
  assert.equal(isDue(s, '2026-12-23T18:00:10.000Z', null, at), true)
  assert.equal(isDue(s, '2026-12-24T18:00:10.000Z', null, at), false)
  assert.equal(isDue(s, null, '2026-12-25T13:50:00.000Z', at), false)
  assert.equal(isDue(s, null, '2026-12-25T13:20:00.000Z', at), true)
  assert.equal(isDue({ ...s, enabled: false }, null, null, at), false)
  const app = await setup()
  try {
    assert.equal((await app.t.backup.tick())?.kind, 'auto')
    assert.equal(await app.t.backup.tick(), null)
  } finally { app.done() }
})

test('retention keeps the recent days, one per month and always the newest', () => {
  const now = new Date('2026-12-24T20:00:00Z')
  const list = ['2026-12-24T18:00:00Z', '2026-12-20T18:00:00Z', '2026-12-01T18:00:00Z', '2026-11-30T18:00:00Z', '2026-11-02T18:00:00Z', '2026-10-31T18:00:00Z', '2026-09-30T18:00:00Z'].map(backupAt)
  assert.deepEqual(expired(list, { keepDays: 7, keepMonths: 3 }, now).map((b) => b.at.slice(0, 10)), ['2026-12-01', '2026-11-02', '2026-09-30'])
  assert.deepEqual(expired([backupAt('2020-01-01T18:00:00Z')], { keepDays: 1, keepMonths: 0 }, now), [])
})

test('the copy of an encrypted database keeps the encryption and the key', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mc-key-'))
  try {
    const db = openEncrypted(path.join(dir, 'a.db'), 'k1')
    db.exec("create table t(a); insert into t values ('dato secreto')")
    db.prepare('vacuum into ?').run(path.join(dir, 'b.db'))
    db.close()
    assert.ok(!readFileSync(path.join(dir, 'b.db')).includes('dato secreto'))
    const copy = openEncrypted(path.join(dir, 'b.db'), 'k1', { readonly: true })
    assert.deepEqual(copy.prepare('select a from t').get(), { a: 'dato secreto' })
    copy.close()
    const wrong = openEncrypted(path.join(dir, 'b.db'), 'k2', { readonly: true })
    assert.throws(() => wrong.prepare('select a from t').get(), /not a database/)
    wrong.close()
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
