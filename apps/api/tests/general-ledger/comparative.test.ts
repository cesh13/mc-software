import { test } from 'node:test'
import assert from 'node:assert/strict'
import { account, accId, costCenter, entry, entryType, get, newApp, standardChart, type App } from './fixtures.js'

async function scenario() {
  const t = await newApp()
  standardChart(t)
  const pd = await entryType(t)
  const a = (c: string) => accId(t, c)
  const pair = (dr: string, cr: string, n: string) => [{ a: a(dr), d: n }, { a: a(cr), c: n }]
  await entry(t, pd, '2025-03', pair('1101', '5101', '100.00'))
  await entry(t, pd, '2025-04', pair('4101', '1101', '30.00'))
  await entry(t, pd, '2026-03', pair('1101', '5101', '150.00'))
  await entry(t, pd, '2026-03', pair('4102', '1102', '20.00'))
  return t
}
const cmp = async (t: App, q: string) => {
  const r = await get(t, `/reports/comparative?${q}`)
  assert.equal(r.status, 200, JSON.stringify(r.json))
  return r.json
}
type R = { code: string; current: string; base: string; change: string; changePct: string | null }
const pick = (rows: R[], code: string) => {
  const r = rows.find((x) => x.code === code)
  return r && [r.current, r.base, r.change, r.changePct]
}

test('comparative income statement: fiscal year to date against last year', async () => {
  const t = await scenario()
  const r = await cmp(t, 'report=resultados&period=2026-03&basePeriod=2025-04')
  assert.deepEqual(r.current, { from: '2026-01', to: '2026-03' })
  assert.deepEqual(r.base, { from: '2025-01', to: '2025-04' })
  assert.deepEqual(pick(r.sections[0].rows, '5101'), ['150.00', '100.00', '50.00', '50.00'])
  assert.deepEqual(pick(r.sections[1].rows, '4101'), ['0.00', '30.00', '-30.00', '-100.00'])
  assert.deepEqual(pick(r.sections[1].rows, '4102'), ['20.00', '0.00', '20.00', null])
  assert.deepEqual([r.summary[0].current, r.summary[0].base, r.summary[0].changePct], ['130.00', '70.00', '85.71'])
})

test('comparative balance sheet and trial balance equal the single reports on each side', async () => {
  const t = await scenario()
  const r = await cmp(t, 'report=general&period=2026-03&basePeriod=2025-12')
  for (const [side, period] of [['current', '2026-03'], ['base', '2025-12']] as const) {
    const single = (await get(t, `/reports/balance-sheet?period=${period}`)).json
    assert.equal(r.sections[0].total[side], single.activo.total)
    assert.equal(r.summary[2][side], single.currentYearResult)
    assert.equal(r.summary[0][side], r.summary[3][side])
    const tb = await cmp(t, 'report=comprobacion&period=2026-03&basePeriod=2025-12')
    const one = (await get(t, `/reports/trial-balance?period=${period}`)).json.rows as { code: string; balance: string }[]
    for (const row of tb.sections[0].rows) assert.equal(row[side], one.find((x) => x.code === row.code)!.balance)
  }
  assert.equal((await get(t, '/reports/comparative?report=otro&period=2026-03&basePeriod=2025-12')).status, 400)
})

test('balances by cost center: columns, month against accumulated, lines without center', async () => {
  const t = await newApp()
  account(t, { code: '4', type: 'gastos', detail: false })
  account(t, { code: '4101', type: 'gastos', parent: '4', cc: true })
  account(t, { code: '4102', type: 'gastos', parent: '4' })
  account(t, { code: '5101', type: 'ingresos', cc: true })
  account(t, { code: '1101' })
  const pd = await entryType(t)
  const adm = await costCenter(t, 'ADM')
  const ven = await costCenter(t, 'VEN')
  await costCenter(t, 'SIN') // never used: no column
  const a = (c: string) => accId(t, c)
  await entry(t, pd, '2026-01', [{ a: a('4101'), d: '10.00', cc: adm }, { a: a('4101'), d: '4.00', cc: ven }, { a: a('1101'), c: '14.00' }])
  const feb = await entry(t, pd, '2026-02', [
    { a: a('4101'), d: '1.00', cc: adm }, { a: a('4102'), d: '9.00' }, { a: a('5101'), c: '50.00', cc: ven }, { a: a('1101'), d: '40.00' },
  ])
  const run = async (q: string) => (await get(t, `/reports/cost-center-balances?${q}`)).json
  const acc = await run('period=2026-02')
  assert.deepEqual(acc.centers.map((c: { code: string }) => c.code), ['ADM', 'VEN'])
  const row = (r: typeof acc, code: string) => {
    const x = r.rows.find((y: { code: string }) => y.code === code)
    return x && [...x.amounts, x.total]
  }
  assert.deepEqual(row(acc, '4101'), ['11.00', '4.00', '15.00'])
  assert.deepEqual(row(acc, '4'), ['11.00', '4.00', '15.00']) // 4102 has no center
  assert.equal(row(acc, '1101'), undefined)
  assert.deepEqual([...acc.results, acc.totalResult], ['-11.00', '46.00', '35.00'])
  const month = await run('period=2026-02&saldos=mensual')
  assert.deepEqual(row(month, '4101'), ['1.00', '0.00', '1.00'])
  t.sqlite.prepare('update gl_journal_lines set cost_center_id = null where entry_id = ? and account_id = ?').run(feb.id, a('4101'))
  const loose = await run('period=2026-02&saldos=mensual')
  assert.deepEqual(loose.centers.map((c: { id: string | null }) => c.id === null), [false, true])
  assert.deepEqual(row(loose, '4101'), ['0.00', '1.00', '1.00'])
})
