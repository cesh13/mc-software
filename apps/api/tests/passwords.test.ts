import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { createTestApp } from '../src/testing/test-app.js'

type T = Awaited<ReturnType<typeof createTestApp>>

async function setup() {
  const t = await createTestApp({ modules: [] })
  const hash = await hashPassword('anterior1')
  for (const [id, role] of [['jefe', 'owner'], ['sup', 'supervisor'], ['ana', 'digitador']]) {
    t.sqlite.prepare("insert into user (id, name, email, role, created_at, updated_at) values (?, ?, ?, ?, 'x', 'x')").run(id, id, `${id}@x.com`, role)
    t.sqlite.prepare("insert into account (id, account_id, provider_id, user_id, password, created_at, updated_at) values (?, ?, 'credential', ?, ?, 'x', 'x')").run(`a-${id}`, id, id, hash)
    for (const n of [1, 2]) {
      t.sqlite.prepare("insert into session (id, expires_at, token, created_at, updated_at, user_id) values (?, 'x', ?, 'x', 'x', ?)").run(`${id}${n}`, `${id}${n}`, id)
    }
  }
  return t
}

const stored = (t: T, id: string) => (t.sqlite.prepare('select password from account where user_id = ?').get(id) as { password: string }).password
const sessions = (t: T, id: string) => (t.sqlite.prepare('select token from session where user_id = ? order by token').all(id) as { token: string }[]).map((s) => s.token)
const mustChange = (t: T, id: string) => (t.sqlite.prepare('select must_change_password as m from user where id = ?').get(id) as { m: number }).m

async function change(t: T, body: unknown) {
  const res = await t.app.request('/api/account/password', {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-test-role': 'digitador', 'x-test-user': 'ana', 'x-test-session': 'ana1' },
  })
  return { status: res.status, json: await res.json() }
}

test('own password: needs the current one, keeps this session and closes the others', async () => {
  const t = await setup()
  t.sqlite.prepare("update user set must_change_password = 1 where id = 'ana'").run()
  assert.equal((await change(t, { currentPassword: 'otra', newPassword: 'nueva-clave' })).json.code, 'contrasena_incorrecta')
  assert.equal((await change(t, { currentPassword: 'anterior1', newPassword: 'corta' })).status, 400)
  assert.equal((await change(t, { currentPassword: 'anterior1', newPassword: 'anterior1' })).json.code, 'contrasena_igual')
  assert.deepEqual(sessions(t, 'ana'), ['ana1', 'ana2'])
  assert.equal((await change(t, { currentPassword: 'anterior1', newPassword: 'nueva-clave' })).status, 200)
  assert.ok(await verifyPassword({ hash: stored(t, 'ana'), password: 'nueva-clave' }))
  assert.deepEqual(sessions(t, 'ana'), ['ana1'])
  assert.equal(mustChange(t, 'ana'), 0)
  assert.equal((await t.app.request('/api/account/password', { method: 'POST' })).status, 401)
})

test('reset of another user: forces a change, signs them out, audited without the password', async () => {
  const t = await setup()
  const res = await t.request('/api/users/ana/password', { role: 'supervisor', userId: 'sup', body: { password: 'temporal-1' } })
  assert.equal(res.status, 200)
  assert.ok(await verifyPassword({ hash: stored(t, 'ana'), password: 'temporal-1' }))
  assert.equal(mustChange(t, 'ana'), 1)
  assert.deepEqual(sessions(t, 'ana'), [])
  assert.equal(sessions(t, 'sup').length, 2)
  const log = t.sqlite.prepare("select detail from core_audit_log where action = 'restablecer-contrasena'").get() as { detail: string }
  assert.ok(!log.detail.includes('temporal'))
})

test('who may reset whom', async () => {
  const t = await setup()
  const body = { password: 'temporal-1' }
  assert.equal((await t.request('/api/users/jefe/password', { role: 'supervisor', userId: 'sup', body })).json.code, 'solo_propietario')
  assert.equal((await t.request('/api/users/sup/password', { role: 'supervisor', userId: 'sup', body })).json.code, 'propia_contrasena')
  assert.equal((await t.request('/api/users/sup/password', { role: 'digitador', userId: 'ana', body })).status, 403)
  assert.equal((await t.request('/api/users/nadie/password', { userId: 'jefe', body })).status, 404)
  assert.equal((await t.request('/api/users/ana/password', { userId: 'jefe', body: { password: 'corta' } })).status, 400)
})
