import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asset, entryLines, get, ok, post, run, setSetting, setup } from './helpers.js'

test('a run posts one balanced entry grouped by account, linked to the run', async () => {
  const s = await setup()
  await asset(s, 'A1', { acquisitionCost: '2400.00' })
  await asset(s, 'A2', { acquisitionCost: '100.00' })
  await asset(s, 'A3', { acquisitionCost: '240.00', expenseAccountId: s.acc.expense2 })
  await asset(s, 'T1', { isDepreciable: false }) // land
  await asset(s, 'F1', { acquisitionDate: '2026-02-01' }) // not bought yet
  const p = await ok(post(s.t, '/runs/preview', { period: '2026-01' }), 'preview', 200)
  assert.equal(p.date, '2026-01-31')
  assert.deepEqual(p.problems, [])
  assert.deepEqual(p.lines.map((x: any) => [x.assetCode, x.amount]), [['A1', '100.00'], ['A2', '4.17'], ['A3', '10.00']])
  const r = await run(s, '2026-01', { expectedTotal: p.total })
  assert.equal(r.total, '114.17')
  assert.equal(r.entryLabel, 'DP 000001')
  assert.deepEqual(entryLines(s.t, r.entryId), [
    { code: '5201', debit: '104.17', credit: '0.00', center: '001' },
    { code: '5202', debit: '10.00', credit: '0.00', center: null },
    { code: '1209', debit: '0.00', credit: '114.17', center: null },
  ])
  const e = s.t.sqlite.prepare('select source, source_ref as ref, concept from gl_journal_entries where id = ?').get(r.entryId) as any
  assert.deepEqual({ ...e }, { source: 'activo_fijo', ref: r.id, concept: 'DEPRECIACION ACUMULADA DEL MES DE ENERO DEL 2026' })
  assert.equal((await post(s.t, '/runs', { period: '2026-01' })).json.code, 'run_exists')
})

test('entry by asset, as the legacy did', async () => {
  const s = await setup()
  await setSetting(s.t, 'postMode', 'por_activo')
  await asset(s, 'A1')
  await asset(s, 'A2')
  const r = await run(s, '2026-01')
  assert.equal(entryLines(s.t, r.entryId).length, 4)
})

test('an asset is depreciated exactly to its residual and then leaves the runs', async () => {
  const s = await setup()
  const a = await asset(s, 'A1', { acquisitionCost: '110.00', salvageValue: '10.00', usefulLifeMonths: 3 })
  await asset(s, 'A2', { acquisitionCost: '2400.00' })
  const totals = []
  for (const m of ['01', '02', '03', '04']) totals.push((await run(s, `2026-${m}`)).total)
  assert.deepEqual(totals, ['133.33', '133.33', '133.34', '100.00'])
  const x = (await get(s.t, `/assets/${a.id}`)).json
  assert.equal(x.status, 'depreciado')
  assert.equal(x.bookValue, '10.00')
})

test('skipped months need confirmation, earlier months are refused, late assets can catch up', async () => {
  const s = await setup()
  const a = await asset(s, 'A1', { acquisitionCost: '2400.00' })
  await run(s, '2026-01')
  const late = await asset(s, 'B1', { acquisitionDate: '2026-01-05', acquisitionCost: '240.00' })
  assert.equal((await post(s.t, '/runs', { period: '2026-03' })).json.code, 'run_gap')
  await run(s, '2026-02')
  assert.equal((await post(s.t, '/runs', { period: '2025-12' })).json.code, 'run_out_of_order')
  await run(s, '2026-04', { allowGap: true })
  const p = await ok(post(s.t, '/runs/preview', { period: '2026-05', catchUp: [late.id] }), 'preview', 200)
  const by = Object.fromEntries(p.lines.map((x: any) => [x.assetId, x]))
  assert.deepEqual([by[a.id].missed, by[a.id].amount], [1, '100.00']) // not chosen: one installment
  assert.deepEqual([by[late.id].missed, by[late.id].installments, by[late.id].amount], [2, 3, '30.00'])
  const r = await run(s, '2026-05', { catchUp: [late.id] })
  assert.equal(r.total, '130.00')
  assert.equal((await get(s.t, `/assets/${late.id}`)).json.installments, 5)
})

test('problems block the run and name the asset', async () => {
  const s = await setup()
  await asset(s, 'A1', { costCenterId: null })
  const p = await ok(post(s.t, '/runs/preview', { period: '2026-01' }), 'preview', 200)
  assert.equal(p.problems[0].code, 'cost_center_missing')
  assert.match(p.problems[0].message, /^A1:/)
  assert.equal((await post(s.t, '/runs', { period: '2026-01' })).status, 409)
  await setSetting(s.t, 'postToGl', false)
  const r = await run(s, '2026-01')
  assert.equal(r.entryId, null)
  assert.equal((await post(s.t, '/runs', { period: '2026-02', date: '2026-03-01' })).json.code, 'date_outside_period')
  assert.equal((await post(s.t, '/runs', { period: '2026-02', expectedTotal: '1.00' })).json.code, 'preview_stale')
})

test('only the last run is voided, with its entry, and the month can be run again', async () => {
  const s = await setup()
  const a = await asset(s, 'A1')
  const r1 = await run(s, '2026-01')
  const r2 = await run(s, '2026-02')
  assert.equal((await post(s.t, `/runs/${r1.id}/void`, { reason: 'Error de costo' })).json.code, 'not_last_run')
  const v = await ok(post(s.t, `/runs/${r2.id}/void`, { reason: 'Error de costo' }), 'void', 200)
  assert.equal(v.status, 'anulada')
  assert.equal((s.t.sqlite.prepare('select is_active as x from gl_journal_entries where id = ?').get(r2.entryId) as any).x, 0)
  assert.equal((await get(s.t, `/assets/${a.id}`)).json.installments, 1)
  const again = await run(s, '2026-02')
  assert.equal(again.total, r2.total)
  assert.equal((await get(s.t, '/runs')).json.length, 3)
})

test('a closed month refuses both the run and the void, leaving nothing half done', async () => {
  const s = await setup()
  await asset(s, 'A1')
  const r = await run(s, '2026-01')
  const close = (p: string) => s.t.sqlite.prepare("insert into core_periods (id, empresa_id, area, period, status, closed_by, closed_at, created_at, updated_at) values (?, ?, 'gl', ?, 'closed', 'x', 'x', 'x', 'x')").run(p, s.t.empresaId, p)
  close('2026-01')
  close('2026-02')
  assert.equal((await post(s.t, `/runs/${r.id}/void`, { reason: 'Error de costo' })).json.code, 'period_closed')
  assert.equal((await post(s.t, '/runs', { period: '2026-02' })).json.code, 'period_closed')
  assert.equal((await get(s.t, '/runs')).json.length, 1)
})

test('retirement month depreciates or not by setting', async () => {
  const s = await setup()
  const a = await asset(s, 'A1')
  await asset(s, 'A2')
  await run(s, '2026-01')
  await ok(post(s.t, `/assets/${a.id}/retire`, { date: '2026-02-10', reason: 'Descarte' }), 'retire', 200)
  const count = async (period: string) => (await post(s.t, '/runs/preview', { period })).json.lines.length
  assert.equal(await count('2026-02'), 2)
  assert.equal(await count('2026-03'), 1)
  await setSetting(s.t, 'depreciateRetirementMonth', false)
  assert.equal(await count('2026-02'), 1)
})
