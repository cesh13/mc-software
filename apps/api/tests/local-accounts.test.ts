import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getAuth, initAuth } from '../src/lib/auth.js'
import { currentSession } from '../src/middleware/auth.js'
import { createTestApp } from '../src/testing/test-app.js'

process.env.BETTER_AUTH_SECRET ??= 'test-secret-test-secret-test-secret'
type T = Awaited<ReturnType<typeof createTestApp>>

// The real Better Auth over the in-memory database.
async function setup() {
  const t = await createTestApp({ modules: [] })
  initAuth(t.db)
  return t
}

const signIn = (email: string, password = 'secreto123') =>
  getAuth().handler(new Request('http://localhost:3001/api/auth/sign-in/email', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
  }))
const base = { name: 'Ana', password: 'secreto123', role: 'digitador' }
const create = (t: T, body: object) => t.request('/api/users', { body: { ...base, ...body } })

test('an account without email signs in with its user name', async () => {
  const t = await setup()
  const made = await create(t, { username: ' Ana.Lopez ', email: '' })
  assert.equal(made.status, 201)
  assert.deepEqual([made.json.username, made.json.email], ['ana.lopez', null])
  assert.equal((await t.request('/api/users')).json[0].email, null)

  const ok = await signIn('ANA.lopez ')
  assert.equal(ok.status, 200)
  const cookie = ok.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const session = await currentSession(new Headers({ cookie }))
  assert.deepEqual(session?.user, { id: made.json.id, name: 'Ana', email: '', role: 'digitador' })

  assert.equal((await signIn('ana.lopez', 'otra-clave')).status, 401)
  assert.equal((await signIn('nadie')).status, 401)
})

test('accounts with email keep working, and may add a user name later', async () => {
  const t = await setup()
  const made = await create(t, { email: 'ana@x.com' })
  assert.deepEqual([made.status, made.json.username, made.json.email], [201, null, 'ana@x.com'])
  assert.equal((await signIn('Ana@X.com')).status, 200)
  const patch = (body: object) => t.request(`/api/users/${made.json.id}`, { method: 'PATCH', body })
  assert.equal((await patch({ username: 'Ana' })).json.username, 'ana')
  assert.equal((await signIn('ana')).status, 200)
  assert.equal((await signIn('ana@x.com')).status, 200)
  assert.equal((await patch({ username: null })).json.username, null)
  assert.equal((await signIn('ana')).status, 401)
})

test('needs a valid user name or email, not taken by someone else', async () => {
  const t = await setup()
  for (const bad of [{}, { username: ' ', email: '' }, { username: 'ab' }, { username: 'a@b.com' }, { username: 'ana lopez' }, { email: 'x@sin-correo.invalid' }]) {
    assert.equal((await create(t, bad)).status, 400, JSON.stringify(bad))
  }
  const ana = (await create(t, { username: 'ana' })).json
  const beto = (await create(t, { username: 'beto' })).json
  assert.equal((await create(t, { username: 'ANA' })).json.code, 'usuario_duplicado')
  const patch = (id: string, body: object) => t.request(`/api/users/${id}`, { method: 'PATCH', body })
  assert.equal((await patch(beto.id, { username: 'ana' })).json.code, 'usuario_duplicado')
  assert.equal((await patch(ana.id, { username: 'ana' })).status, 200)
  // Without email, the user name is the only way in.
  assert.equal((await patch(ana.id, { username: null })).json.code, 'usuario_requerido')
})
