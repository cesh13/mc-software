import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addEmpresa, addUser } from '../parties/helpers.js'
import { get, mk, ok, post, purchase, put, setup } from './helpers.js'

test('every route declares a permission', async () => {
  const { t } = await setup()
  addUser(t, 'u-nadie')
  const o = { role: 'sin-rol', userId: 'u-nadie' }
  const calls = [
    ...['/entries', '/entries/suggest', '/entries/x', '/books/compras', '/summary', '/income/by-person', '/income/codes', '/annexes', '/annexes/runs',
      '/annexes/1', '/periods'].map((p) => get(t, p, o)),
    ...['/entries', '/entries/classify', '/entries/reassign', '/entries/read-dte', '/entries/import-dte', '/entries/import-rows', '/entries/x/void',
      '/annexes/1/generate', '/periods/2026-11/close', '/periods/2026-11/reopen', '/periods/2026-11/file'].map((p) => post(t, p, {}, o)),
    put(t, '/entries/x', {}, o), put(t, '/income/codes', {}, o),
  ]
  for (const r of await Promise.all(calls)) assert.equal(r.status, 403)
})

test('digitador captures, supervisor closes', async () => {
  const { t, supplier } = await setup()
  addUser(t, 'dig')
  addUser(t, 'con')
  const dig = { role: 'digitador', userId: 'dig' }
  const e = await mk(t, purchase('1', supplier), dig)
  assert.equal((await post(t, `/entries/${e.id}/void`, { kind: 'error', reason: 'prueba' }, dig)).status, 403)
  assert.equal((await post(t, '/periods/2026-11/close', {}, dig)).status, 403)
  const con = { role: 'consulta', userId: 'con' }
  assert.equal((await get(t, '/books/compras?from=2026-11&to=2026-11', con)).status, 200)
  assert.equal((await post(t, '/entries', purchase('2', supplier), con)).status, 403)
})

test('another empresa sees nothing', async () => {
  const { t, supplier } = await setup()
  addEmpresa(t, 'e2', 'DOS')
  await ok(t.request('/api/empresa-modules/e2/tax', { method: 'PUT', body: { enabled: true } }))
  const e = await mk(t, purchase('1', supplier))
  const o = { empresaId: 'e2' }
  assert.equal((await get(t, `/entries/${e.id}`, o)).status, 404)
  assert.deepEqual((await get(t, '/entries?book=compras&period=2026-11', o)).json, [])
  assert.equal((await post(t, '/entries/classify', { ids: [e.id], costClass: '2' }, o)).status, 409)
  assert.equal((await post(t, '/entries', purchase('1', supplier), o)).status, 400)
})
