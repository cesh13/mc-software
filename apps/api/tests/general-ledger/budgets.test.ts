import { test } from 'node:test'
import assert from 'node:assert/strict'
import { account, accId, addUser, costCenter, entry, entryType, get, newApp, post, put, type App } from './fixtures.js'

const twelve = (n: string) => Array<string>(12).fill(n)
const PERIOD = '2026-05'

async function setup() {
  const t = await newApp()
  account(t, { code: '1101' })
  account(t, { code: '4', type: 'gastos', detail: false })
  account(t, { code: '4101', type: 'gastos', parent: '4', cc: true })
  account(t, { code: '4102', type: 'gastos', parent: '4' })
  account(t, { code: '5101', type: 'ingresos' })
  const adm = await costCenter(t, 'ADM')
  const ven = await costCenter(t, 'VEN')
  return { t, adm, ven, a: (c: string) => accId(t, c) }
}
const save = (t: App, accountId: string, months: string[], costCenterId?: string) =>
  put(t, '/budgets/row', { period: PERIOD, accountId, months, costCenterId })
type Amounts = { code: string; annual: string; budget: string; actual: string; variance: string; executedPct: string | null }
const vals = (r?: Amounts) => r && [r.annual, r.budget, r.actual, r.variance, r.executedPct]

test('budget capture: upsert, clear, rules, fiscal year created on first use', async () => {
  const { t, a, adm } = await setup()
  const empty = (await get(t, `/budgets?period=${PERIOD}`)).json
  assert.equal(empty.fiscalYear.id, null)
  assert.equal(empty.periods.length, 12)
  assert.equal((await save(t, a('4102'), ['1.00'])).json.code, 'wrong_month_count')
  assert.equal((await save(t, a('4'), twelve('1.00'))).json.code, 'account_not_detail')
  assert.equal((await save(t, a('4102'), twelve('1.00'), adm)).json.code, 'cost_center_not_allowed')
  assert.equal((await save(t, a('4102'), twelve('x'))).status, 400)
  assert.equal((await get(t, '/fiscal-years')).json.length, 0) // failed saves leave nothing

  const months = twelve('10.00')
  const r = await save(t, a('4102'), months)
  assert.equal(r.status, 200, JSON.stringify(r.json))
  assert.ok(r.json.fiscalYear.id)
  assert.equal(r.json.rows[0].total, '120.00')
  months[2] = '12.5'
  // Twice with no cost center: still one row (the unique index cannot see nulls).
  const again = await save(t, a('4102'), months)
  assert.deepEqual([again.json.rows.length, again.json.rows[0].total, again.json.rows[0].months[2]], [1, '122.50', '12.50'])
  await save(t, a('4101'), twelve('1.00'), adm)
  await save(t, a('4101'), twelve('2.00'))
  assert.equal((await get(t, `/budgets?period=${PERIOD}`)).json.rows.length, 3)
  const cleared = await save(t, a('4102'), twelve('0'))
  assert.equal(cleared.json.rows.length, 2)
  const n = t.sqlite.prepare("select count(*) n from core_audit_log where action = 'presupuestar'").get() as { n: number }
  assert.equal(n.n, 5)
  addUser(t, 'con')
  const denied = await put(t, '/budgets/row', { period: PERIOD, accountId: a('4102'), months }, { role: 'consulta', userId: 'con' })
  assert.equal(denied.status, 403)
})

test('budget against actuals: ranges, roll-up, cost center, closing entry left out, groupings', async () => {
  const { t, a, adm, ven } = await setup()
  t.sqlite.prepare("insert into coa_budget_groups (id, empresa_id, code, name, is_active, created_at, updated_at) values ('g1', ?, 'OPE', 'Operación', 1, 'x', 'x')").run(t.empresaId)
  t.sqlite.prepare("update coa_accounts set budget_group_id = 'g1' where code = '4'").run()
  const pd = await entryType(t)
  await save(t, a('4101'), twelve('100.00'), adm)
  await save(t, a('4101'), twelve('50.00'), ven)
  await save(t, a('4102'), twelve('10.00'))
  await save(t, a('5101'), twelve('300.00'))
  await entry(t, pd, '2026-01', [{ a: a('4101'), d: '120.00', cc: adm }, { a: a('1101'), c: '120.00' }])
  await entry(t, pd, '2026-02', [{ a: a('4101'), d: '30.00', cc: ven }, { a: a('1101'), d: '470.00' }, { a: a('5101'), c: '500.00' }])
  await entry(t, pd, '2026-03', [{ a: a('4102'), d: '99.00' }, { a: a('1101'), c: '99.00' }])
  const run = async (q: string) => (await get(t, `/reports/budget?${q}`)).json
  const r = await run('from=2026-01&to=2026-02')
  const row = (rep: typeof r, type: string, code: string) =>
    vals(rep.sections.find((s: { type: string }) => s.type === type)?.rows.find((x: Amounts) => x.code === code))
  assert.deepEqual(row(r, 'gastos', '4101'), ['1800.00', '300.00', '150.00', '-150.00', '50.00'])
  assert.deepEqual(row(r, 'gastos', '4'), ['1920.00', '320.00', '150.00', '-170.00', '46.88'])
  assert.deepEqual(row(r, 'ingresos', '5101'), ['3600.00', '600.00', '500.00', '-100.00', '83.33'])
  assert.deepEqual(vals(r.result), ['1680.00', '280.00', '350.00', '70.00', '125.00'])
  assert.deepEqual(r.sections.map((s: { type: string }) => s.type), ['ingresos', 'gastos'])
  assert.deepEqual(r.groups.map((g: { code: string | null; actual: string }) => [g.code, g.actual]), [['OPE', '150.00'], [null, '500.00']])
  const v = await run(`from=2026-01&to=2026-02&costCenterId=${ven}`)
  assert.deepEqual(row(v, 'gastos', '4'), ['600.00', '100.00', '30.00', '-70.00', '30.00'])
  assert.equal((await run('from=2025-12&to=2026-01')).code, 'range_across_years')

  account(t, { code: '3101', type: 'capital' })
  await post(t, '/annual-close/apply', { period: '2026-12', entryTypeId: pd, resultAccountId: a('3101') })
  assert.deepEqual(row(await run('from=2026-01&to=2026-12'), 'ingresos', '5101')?.[2], '500.00')
})

test('an old budget on a parent account is not added to that of its sub-accounts', async () => {
  const { t, a } = await setup()
  const fy = (await save(t, a('5101'), twelve('1.00'))).json.fiscalYear.id
  t.sqlite.prepare("insert into gl_budgets (id, empresa_id, fiscal_year_id, account_id, month, amount, updated_at) values ('p', ?, ?, ?, 1, '500.00', 'x')").run(t.empresaId, fy, a('4'))
  const gastos = async () => {
    const r = (await get(t, '/reports/budget?from=2026-01&to=2026-12')).json
    return [r.sections[1].total.budget, r.ignoredParents]
  }
  assert.deepEqual(await gastos(), ['500.00', []])
  await save(t, a('4102'), twelve('10.00'))
  assert.deepEqual(await gastos(), ['120.00', ['4']])
  assert.equal((await save(t, a('4'), twelve('0'))).status, 200) // and it can be cleared
  assert.deepEqual(await gastos(), ['120.00', []])
})

test('copy a budget from last year or from real movement, with a percentage', async () => {
  const { t, a, adm } = await setup()
  const pd = await entryType(t)
  await entry(t, pd, '2025-02', [{ a: a('4101'), d: '33.33', cc: adm }, { a: a('1101'), c: '33.33' }])
  const copy = (body: object) => post(t, '/budgets/copy', { period: PERIOD, fromPeriod: '2025-01', source: 'real', ...body })
  assert.equal((await copy({ source: 'presupuesto' })).json.code, 'nothing_to_copy')
  const r = await copy({ percent: '10' })
  assert.equal(r.status, 200, JSON.stringify(r.json))
  assert.deepEqual([r.json.rows.length, r.json.rows[0].costCenterCode, r.json.rows[0].months[1], r.json.rows[0].total], [1, 'ADM', '36.66', '36.66'])
  assert.equal((await copy({})).json.code, 'budget_exists')
  await save(t, a('4102'), twelve('5.00'))
  const again = await copy({ replace: true, percent: '-50' })
  assert.deepEqual([again.json.rows.length, again.json.rows[0].total], [1, '16.67'])
  const next = await post(t, '/budgets/copy', { period: '2027-01', fromPeriod: PERIOD, source: 'presupuesto' })
  assert.deepEqual([next.json.fiscalYear.startPeriod, next.json.rows[0].total], ['2027-01', '16.67'])
  assert.equal((await copy({ source: 'presupuesto', fromPeriod: PERIOD })).json.code, 'same_fiscal_year')
})
