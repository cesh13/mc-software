import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asset, assetBody, get, ok, patch, post, run, setup } from './helpers.js'

test('an asset takes accounts and life from its category; the monthly amount is computed', async () => {
  const s = await setup()
  const a = await asset(s, 'equ001', { salvageValue: '40' })
  assert.equal(a.code, 'EQU001')
  assert.equal(a.expenseAccountId, s.acc.expense)
  assert.equal(a.usefulLifeMonths, 24)
  assert.equal(a.depreciable, '960.00')
  assert.equal(a.monthly, '40.00')
  assert.equal(a.bookValue, '1000.00')
  const own = await asset(s, 'EQU002', { expenseAccountId: s.acc.expense2, usefulLifeMonths: 12 })
  assert.equal(own.expenseAccountId, s.acc.expense2)
  assert.equal((await get(s.t, '/assets/next-code?prefix=equ')).json.code, 'EQU003')
  assert.equal((await post(s.t, '/assets', assetBody(s, 'EQU001'))).json.code, 'code_duplicate')
})

test('invalid figures are refused', async () => {
  const s = await setup()
  const code = async (over: Record<string, unknown>) => (await post(s.t, '/assets', assetBody(s, 'X1', over))).json.code
  assert.equal(await code({ salvageValue: '1000.00' }), 'salvage_invalid')
  assert.equal(await code({ inServiceDate: '2025-12-31' }), 'service_date_invalid')
  assert.equal(await code({ openingAccumulated: '100.00' }), 'opening_period_required')
  assert.equal(await code({ openingAccumulated: '1000.01', openingPeriod: '2026-03' }), 'opening_too_high')
  assert.equal((await post(s.t, '/assets', assetBody(s, 'X1', { acquisitionCost: '0' }))).status, 400)
})

test('patching one field leaves the others alone', async () => {
  const s = await setup()
  const a = await asset(s, 'A1', { salvageValue: '100.00', openingAccumulated: '90.00', openingPeriod: '2026-02' })
  assert.equal(a.openingInstallments, 2)
  const b = await ok(patch(s.t, `/assets/${a.id}`, { name: 'Otro nombre' }), 'patch', 200)
  assert.equal(b.name, 'Otro nombre')
  assert.equal(b.salvageValue, '100.00')
  assert.equal(b.openingAccumulated, '90.00')
  assert.equal(b.monthly, a.monthly)
})

test('changing cost with depreciation asks to confirm and spreads what is left', async () => {
  const s = await setup()
  const a = await asset(s, 'A1', { acquisitionCost: '2400.00' })
  await run(s, '2026-01')
  await run(s, '2026-02')
  const ask = await patch(s.t, `/assets/${a.id}`, { acquisitionCost: '4600.00' })
  assert.equal(ask.json.code, 'recalc_confirm')
  assert.match(ask.json.error ?? ask.json.message, /200\.00/)
  const b = await ok(patch(s.t, `/assets/${a.id}`, { acquisitionCost: '4600.00', confirmRecalc: true }), 'patch', 200)
  assert.equal(b.monthly, '200.00') // (4600 − 200) / 22
  assert.equal(b.accumulated, '200.00')
  assert.equal((await run(s, '2026-03')).total, '200.00')
  assert.equal((await patch(s.t, `/assets/${a.id}`, { acquisitionCost: '300.00' })).json.code, 'below_accumulated')
  assert.equal((await patch(s.t, `/assets/${a.id}`, { usefulLifeMonths: 3 })).json.code, 'life_too_short')
  assert.equal((await patch(s.t, `/assets/${a.id}`, { acquisitionDate: '2026-02-01' })).json.code, 'date_locked')
  assert.equal((await patch(s.t, `/assets/${a.id}`, { openingAccumulated: '5.00', openingPeriod: '2026-01' })).json.code, 'opening_locked')
  const sch = await ok(get(s.t, `/assets/${a.id}/schedule`), 'schedule', 200)
  assert.equal(sch.rows.length, 24)
  assert.deepEqual(sch.rows.map((r: any) => r.posted).slice(0, 4), [true, true, true, false])
  assert.equal(sch.rows.at(-1).bookValue, '0.00')
  assert.equal(sch.rows.at(-1).period, '2027-12')
})

test('catalogs in use cannot be deactivated; retired assets free them', async () => {
  const s = await setup()
  const a = await asset(s, 'A1')
  assert.equal((await post(s.t, `/locations/${s.location}/deactivate`)).json.code, 'catalog_in_use')
  await run(s, '2026-01')
  await run(s, '2026-02')
  assert.equal((await post(s.t, `/assets/${a.id}/retire`, { date: '2026-01-31', reason: 'Vendido' })).json.code, 'date_before_last_run')
  const r = await ok(post(s.t, `/assets/${a.id}/retire`, { date: '2026-02-28', reason: 'Vendido' }), 'retire', 200)
  assert.equal(r.status, 'retirado')
  await ok(post(s.t, `/locations/${s.location}/deactivate`), 'deactivate', 200)
  assert.equal((await post(s.t, '/assets', assetBody(s, 'A2'))).json.code, 'reference_invalid')
  assert.equal((await patch(s.t, `/assets/${a.id}`, { name: 'x' })).json.code, 'asset_retired')
  const back = await ok(post(s.t, `/assets/${a.id}/reactivate`), 'reactivate', 200)
  assert.equal(back.retiredOn, null)
})

test('another empresa sees nothing; roles follow their packages', async () => {
  const s = await setup()
  const a = await asset(s, 'A1')
  const now = 'x'
  s.t.sqlite.prepare('insert into core_empresas (id, name, siglas, created_at, updated_at) values (?, ?, ?, ?, ?)').run('e2', 'Dos', 'DOS', now, now)
  await ok(s.t.request('/api/empresa-modules/e2/fixed-assets', { method: 'PUT', body: { enabled: true } }), 'activate', 200)
  assert.equal((await get(s.t, `/assets/${a.id}`, { empresaId: 'e2' })).status, 404)
  assert.deepEqual((await get(s.t, '/assets', { empresaId: 'e2' })).json, [])
  s.t.sqlite.prepare("insert into user (id, name, email, role, created_at, updated_at) values ('d1','D','d@test.local','digitador','x','x')").run()
  s.t.sqlite.prepare("insert into core_user_empresas (user_id, empresa_id, created_at) values ('d1', ?, 'x')").run(s.t.empresaId)
  const o = { role: 'digitador', userId: 'd1' }
  assert.equal((await post(s.t, '/assets', assetBody(s, 'A2'), o)).status, 201)
  assert.equal((await post(s.t, '/runs', { period: '2026-01' }, o)).status, 403)
  assert.equal((await get(s.t, '/reports/register?at=2026-01-31', o)).status, 403)
})
