import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entry } from '../general-ledger/fixtures.js'
import { account } from '../general-ledger/fixtures.js'
import { asset, get, ok, post, run, setup } from './helpers.js'

test('register at a date: computed accumulated, groups and filters', async () => {
  const s = await setup()
  await asset(s, 'A1', { acquisitionCost: '2400.00', custodianId: s.custodian })
  await asset(s, 'A2', { acquisitionCost: '240.00', acquisitionDate: '2026-02-10', locationId: null })
  await asset(s, 'T1', { isDepreciable: false, acquisitionCost: '5000.00' })
  await asset(s, 'O1', { acquisitionCost: '2400.00', acquisitionDate: '2025-01-01', openingAccumulated: '1200.00', openingPeriod: '2025-12' })
  await run(s, '2026-01')
  await run(s, '2026-02')
  const at = async (q: string) => ok(get(s.t, `/reports/register?${q}`), q, 200)
  const jan = await at('at=2026-01-31')
  assert.deepEqual(jan.groups[0].rows.map((r: any) => [r.code, r.accumulated, r.bookValue]), [
    ['A1', '100.00', '2300.00'], ['O1', '1300.00', '1100.00'], ['T1', '0.00', '5000.00'],
  ])
  assert.equal(jan.totals.bookValue, '8400.00')
  const old = await at('at=2025-11-30')
  assert.deepEqual(old.groups[0].rows.map((r: any) => [r.code, r.accumulated]), [['O1', '0.00']])
  const area = await at('at=2026-02-28&groupBy=area')
  assert.deepEqual(area.groups.map((g: any) => [g.label, g.totals.count]), [['(sin área)', 1], ['A1 - Administración', 3]])
  const land = await at('at=2026-02-28&type=no_depreciable&groupBy=cuenta')
  assert.deepEqual(land.groups.map((g: any) => [g.key, g.totals.cost]), [['1201', '5000.00']])
  assert.equal((await get(s.t, '/reports/register?at=28/02/2026')).status, 400)
})

test('retired assets stay in reports of earlier dates', async () => {
  const s = await setup()
  const a = await asset(s, 'A1')
  await run(s, '2026-01')
  await ok(post(s.t, `/assets/${a.id}/retire`, { date: '2026-02-10', reason: 'Descarte' }), 'retire', 200)
  assert.equal((await get(s.t, '/reports/register?at=2026-02-09')).json.totals.count, 1)
  assert.equal((await get(s.t, '/reports/register?at=2026-02-10')).json.totals.count, 0)
})

test('depreciation by month range leaves voided runs out', async () => {
  const s = await setup()
  await asset(s, 'A1', { acquisitionCost: '2400.00' })
  await run(s, '2026-01')
  const r = await run(s, '2026-02')
  await ok(post(s.t, `/runs/${r.id}/void`, { reason: 'Prueba de anulación' }), 'void', 200)
  const rep = (await get(s.t, '/reports/depreciation?from=2026-01&to=2026-12')).json
  assert.equal(rep.total, '100.00')
  assert.deepEqual(rep.byPeriod, [{ period: '2026-01', count: 1, total: '100.00' }])
  assert.equal(rep.rows[0].entryLabel, 'DP 000001')
  assert.equal((await get(s.t, '/reports/depreciation?from=2026-02&to=2026-01')).status, 400)
})

test('reconciliation: matches after the purchase entry and shows manual differences', async () => {
  const s = await setup()
  const cash = account(s.t, { code: '1101' })
  await asset(s, 'A1', { acquisitionCost: '2400.00' })
  await run(s, '2026-01')
  const rec = async () => (await get(s.t, '/reports/reconciliation?at=2026-01-31')).json.rows
    .map((r: any) => [r.accountCode, r.kind, r.module, r.ledger, r.difference])
  assert.deepEqual(await rec(), [
    ['1201', 'activo', '2400.00', '0.00', '2400.00'], ['1209', 'depreciacion', '100.00', '100.00', '0.00'],
  ])
  await entry(s.t, s.entryTypeId, '2026-01', [{ a: s.acc.asset, d: '2400.00' }, { a: cash, c: '2400.00' }])
  await entry(s.t, s.entryTypeId, '2026-01', [{ a: s.acc.accum, d: '7.00' }, { a: cash, c: '7.00' }])
  assert.deepEqual(await rec(), [
    ['1201', 'activo', '2400.00', '2400.00', '0.00'], ['1209', 'depreciacion', '100.00', '93.00', '7.00'],
  ])
})
