import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accounting, calc, close, concept, employee, get, ok, paid, post, put, run, setup, type App } from './helpers.js'

const reason = { reason: 'Corrección de prueba' }
const code = async (res: Promise<{ status: number; json: any }>) => { const r = await res; return [r.status, r.json.code] }

test('one live payroll per fortnight; the second waits for the first', async () => {
  const t = await setup()
  await employee(t, 'E1', '600.00')
  const first = await run(t, '2026-08', 1)
  assert.deepEqual(await code(post(t, '/runs', { type: 'planilla', period: '2026-08', fortnight: 1, payDate: '2026-08-15' })), [409, 'run_duplicate'])
  const second = await run(t, '2026-08', 2)
  assert.deepEqual(await code(post(t, `/runs/${second}/calculate`)), [409, 'first_fortnight_open'])
  assert.deepEqual(await code(post(t, `/runs/${first}/close`)), [409, 'run_not_calculated'])
  await ok(post(t, `/runs/${first}/void`, reason), 'void', 200)
  await run(t, '2026-08', 1)
})

test('what changed after calculating stops the closing', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  const id = await run(t, '2026-08', 1)
  await calc(t, id)
  await ok(post(t, `/employees/${e}/salaries`, { effectiveFrom: '2026-08-01', amount: '700.00', reason: 'Aumento' }), 'raise')
  assert.deepEqual(await code(post(t, `/runs/${id}/close`)), [409, 'run_stale'])
  await calc(t, id)
  assert.equal((await close(t, id)).gross, '350.00')
  assert.deepEqual(await code(post(t, `/runs/${id}/calculate`)), [409, 'run_closed'])
  assert.deepEqual(await code(post(t, `/runs/${id}/void`, reason)), [409, 'run_closed'])
})

test('a negative net cannot be closed', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  const id = await run(t, '2026-08', 1)
  await ok(post(t, `/runs/${id}/novelties`, { employeeId: e, kind: 'concepto', conceptId: await concept(t, 'ANTICIPO'), amount: '400.00' }), 'advance')
  await calc(t, id)
  assert.deepEqual(await code(post(t, `/runs/${id}/close`)), [409, 'net_negative'])
})

test('reopening goes in order, from the last one', async () => {
  const t = await setup()
  await employee(t, 'E1', '600.00')
  const first = await paid(t, '2026-08', 1)
  const second = await paid(t, '2026-08', 2)
  assert.deepEqual(await code(post(t, `/runs/${first.id}/reopen`, reason)), [409, 'later_run_closed'])
  assert.equal((await post(t, `/runs/${second.id}/reopen`, { reason: 'corto' })).status, 400)
  await ok(post(t, `/runs/${second.id}/reopen`, reason), 'reopen 2', 200)
  await ok(post(t, `/runs/${first.id}/reopen`, reason), 'reopen 1', 200)
})

const ledger = (t: App) => t.sqlite.prepare(`select a.code, l.debit, l.credit, e.is_active as live, e.concept from gl_journal_lines l
  join gl_journal_entries e on e.id = l.entry_id join coa_accounts a on a.id = l.account_id order by l.debit desc, a.code`).all() as
  { code: string; debit: string; credit: string; live: number; concept: string }[]

test('the entry balances, has no names, and reopening voids it', async () => {
  const t = await setup()
  const { department } = await accounting(t)
  await employee(t, 'E1', '1200.00', { departmentId: department })
  const d = await paid(t, '2026-08', 1)
  const preview = await ok(get(t, `/runs/${d.id}/entry`), 'preview', 200)
  assert.equal(preview.totals.debit, preview.totals.credit)
  // Salary 600.00 + employer 97.50 on one side; net and withholdings on the other.
  assert.equal(preview.totals.debit, '697.50')
  const posted = await ok(post(t, `/runs/${d.id}/post`), 'post', 200)
  assert.equal(posted.entry.period, '2026-08')
  const rows = ledger(t)
  assert.deepEqual(rows.map((r) => [r.code, r.debit, r.credit]).sort(), [['2101', '0.00', '207.18'], ['2102', '0.00', '490.32'], ['4101', '697.50', '0.00']])
  assert.ok(rows.every((r) => !/Ana|E1/.test(r.concept)))
  assert.deepEqual(await code(post(t, `/runs/${d.id}/post`)), [409, 'already_posted'])
  const back = await ok(post(t, `/runs/${d.id}/reopen`, reason), 'reopen', 200)
  assert.equal(back.isPosted, false)
  assert.ok(ledger(t).every((r) => r.live === 0))
  await close(t, d.id)
  await ok(post(t, `/runs/${d.id}/post`), 'post again', 200)
})

test('without accounts it says which ones are missing', async () => {
  const t = await setup()
  await employee(t, 'E1', '600.00')
  const d = await paid(t, '2026-08', 1)
  assert.deepEqual(await code(post(t, `/runs/${d.id}/post`)), [409, 'posting_not_configured'])
  const { department } = await accounting(t)
  const r = await post(t, `/runs/${d.id}/post`)
  assert.match(r.json.error, /centro de costo para la cuenta 4101/)
  assert.ok(department)
})

test('legal values: a gap in the tax table is rejected; changing one asks to confirm again', async () => {
  const t = await setup()
  const list = (await get(t, '/params')).json as { id: string; kind: string; value: any; effectiveFrom: string; isConfirmed: boolean }[]
  const isss = list.find((p) => p.kind === 'isss')!
  assert.equal(isss.isConfirmed, false)
  assert.equal((await ok(post(t, `/params/${isss.id}/confirm`), 'confirm', 200)).isConfirmed, true)
  const changed = await ok(put(t, '/params', { kind: 'isss', effectiveFrom: isss.effectiveFrom, value: { ...isss.value, employeeRate: '4' }, source: 'Prueba' }), 'save', 200)
  assert.equal(changed.isConfirmed, false)
  const renta = list.find((p) => p.kind === 'renta')!
  const monthly = renta.value.monthly.map((b: any, i: number) => (i === 1 ? { ...b, from: '551.00' } : b))
  assert.deepEqual(await code(put(t, '/params', { kind: 'renta', effectiveFrom: '2027-01-01', value: { ...renta.value, monthly }, source: '' })), [400, 'param_invalid'])
  assert.deepEqual((await ok(post(t, '/params/defaults'), 'again', 200)), { concepts: 0, params: 0 })
})
