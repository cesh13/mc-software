import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { filesDir } from '../src/lib/data-dir.js'
import { createTestApp } from '../src/testing/test-app.js'

type T = Awaited<ReturnType<typeof createTestApp>>
const LIST = '/api/files?entity=gl.entry&entityId=e1'

async function setup() {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger'] })
  for (const id of ['cap', 'con']) {
    t.sqlite.prepare("insert into user (id, name, email, created_at, updated_at) values (?, ?, ?, 'x', 'x')").run(id, id, id)
    t.sqlite.prepare("insert into core_user_empresas values (?, 'empresa-test', 'x')").run(id)
  }
  return t
}

const headers = (t: T, role: string, empresaId = t.empresaId) =>
  ({ 'x-test-role': role, 'x-test-user': role === 'consulta' ? 'con' : 'cap', 'x-empresa-id': empresaId })

async function upload(t: T, name: string, content: string, role = 'digitador') {
  const form = new FormData()
  form.set('file', new File([content], name))
  const res = await t.app.request(LIST, { method: 'POST', headers: headers(t, role), body: form })
  return { status: res.status, json: await res.json() }
}

const diskPath = (t: T, id: string) =>
  path.join(filesDir(), (t.sqlite.prepare('select path from core_files where id = ?').get(id) as { path: string }).path)

test('upload, list, download and remove an attachment', async () => {
  const t = await setup()
  const up = await upload(t, 'factura ñ.pdf', 'contenido de prueba')
  assert.equal(up.status, 201)
  assert.equal(up.json.mime, 'application/pdf')
  assert.equal(up.json.fileKey, undefined)
  // Encrypted on disk.
  assert.ok(!readFileSync(diskPath(t, up.json.id)).includes('contenido'))
  const got = await t.app.request(`/api/files/${up.json.id}/content`, { headers: headers(t, 'consulta') })
  assert.equal(await got.text(), 'contenido de prueba')
  assert.match(got.headers.get('content-disposition')!, /^attachment; .*filename\*=UTF-8''factura%20%C3%B1\.pdf$/)
  assert.equal((await t.request(LIST)).json.length, 1)
  assert.equal((await t.request(`/api/files/${up.json.id}/void`, { method: 'POST' })).status, 200)
  assert.equal((await t.request(LIST)).json.length, 0)
  assert.equal((await t.request(`/api/files/${up.json.id}/content`)).status, 404)
  const log = t.sqlite.prepare("select action from core_audit_log where entity = 'gl.entry' order by at, rowid").all() as { action: string }[]
  assert.deepEqual(log.map((l) => l.action), ['adjuntar', 'quitar-adjunto'])
})

test('permissions, types and empresas are enforced', async () => {
  const t = await setup()
  assert.equal((await upload(t, 'a.pdf', 'x', 'consulta')).status, 403)
  for (const name of ['a.exe', 'a.html', 'a.svg', 'sin-extension']) assert.equal((await upload(t, name, 'x')).json.code, 'file_type')
  assert.equal((await upload(t, 'a.pdf', '')).json.code, 'file_empty')
  assert.equal((await t.request('/api/files?entity=nope&entityId=1')).status, 400)
  const up = await upload(t, '..\\..\\a.txt', 'x')
  assert.equal(up.json.name, 'a.txt')
  t.sqlite.prepare("insert into core_empresas (id, name, siglas, created_at, updated_at) values ('otra', 'Otra', 'OTR', 'x', 'x')").run()
  assert.equal((await t.request(`/api/files/${up.json.id}/content`, { empresaId: 'otra' })).status, 404)
})

test('a damaged file is reported, never returned', async () => {
  const t = await setup()
  const up = await upload(t, 'a.txt', 'importante')
  const file = diskPath(t, up.json.id)
  const raw = readFileSync(file)
  raw[raw.length - 1]! ^= 1
  writeFileSync(file, raw)
  const res = await t.request(`/api/files/${up.json.id}/content`)
  assert.equal(res.status, 409)
  assert.equal(res.json.code, 'file_damaged')
})
