import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { RunDetail } from '@accounting/shared'
import { amounts, calc, close, concept, employee, get, lineOf, ok, paid, post, setup, type App } from './helpers.js'

const aguinaldo = async (t: App): Promise<string> =>
  (await ok(post(t, '/runs', { type: 'aguinaldo', year: 2026, payDate: '2026-12-11' }), 'aguinaldo')).id

test('aguinaldo by years of service, proportional, exempt and taxed', async () => {
  const t = await setup()
  const six = await employee(t, 'E1', '600.00', { hasAlimony: true })
  const ten = await employee(t, 'E2', '3000.00', { hireDate: '2010-03-01' })
  const recent = await employee(t, 'E3', '600.00', { hireDate: '2026-06-13' })
  await employee(t, 'E4', '600.00', { isEventual: true })
  const id = await aguinaldo(t)
  const d = await calc(t, id)
  assert.equal(d.lines.length, 3)
  // 19 days of 20.00; court-ordered 30 %.
  assert.deepEqual(amounts(d, six), { AGUINALDO: '380.00', PROCU: '114.00', net: '266.00' })
  // 21 days of 100.00; exempt up to 1500 in 2026; 600 more on the 30 % bracket.
  assert.deepEqual(amounts(d, ten), { AGUINALDO: '2100.00', RENTA: '180.00', net: '1920.00' })
  // 15 days x 183/365.
  assert.equal(amounts(d, recent).AGUINALDO, '150.41')
  await ok(post(t, `/runs/${id}/novelties`, { employeeId: recent, kind: 'concepto', conceptId: await concept(t, 'AGUINALDO'), amount: '200.00' }), 'typed')
  assert.equal(amounts(await calc(t, id), recent).AGUINALDO, '200.00')
  assert.equal((await post(t, '/runs', { type: 'aguinaldo', year: 2026, payDate: '2026-12-15' })).status, 409)
})

const leave = async (t: App, employeeId: string, over: Record<string, unknown>): Promise<RunDetail> =>
  ok(post(t, '/runs', { type: 'liquidacion', payDate: '2026-06-30', severance: { employeeId, reason: 'despido', date: '2026-06-30', ...over } }), 'liquidation')

test('dismissal: compensation, vacation and aguinaldo in proportion', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00', { hireDate: '2023-01-01' })
  const run = await leave(t, e, { pendingDays: 15, vacationFrom: '2026-01-01' })
  const d = await calc(t, run.id)
  // 1277 days / 365 x 600; 300 x 1.30 x 181/365; 19 days x 200/365.
  assert.deepEqual(amounts(d, e), {
    SUELDO: '300.00', INDEM: '2099.18', VACPROP: '193.40', AGUIPROP: '208.22', ISSS: '14.80', AFP: '35.77',
    ISSSP: '37.01', AFPP: '43.17', net: '2750.23',
  })
  await close(t, run.id)
  const after = (await get(t, `/employees/${e}`)).json
  assert.deepEqual([after.isActive, after.terminationDate], [false, '2026-06-30'])
  await ok(post(t, `/runs/${run.id}/reopen`, { reason: 'Se corrige la fecha' }), 'reopen', 200)
  assert.equal((await get(t, `/employees/${e}`)).json.isActive, true)
})

test('caps: four minimum wages on dismissal, two on resignation after two years', async () => {
  const t = await setup()
  const only = { includeVacation: false, includeAguinaldo: false }
  const a = await employee(t, 'E1', '3000.00', { hireDate: '2025-07-01' })
  const b = await employee(t, 'E2', '3000.00', { hireDate: '2024-07-01' })
  const c = await employee(t, 'E3', '3000.00', { hireDate: '2024-07-02' })
  const pay = async (e: string, reason: string) => (await calc(t, (await leave(t, e, { reason, ...only, pendingDays: 1 })).id)).lines[0]!.items.find((i) => i.code === 'INDEM')?.amount
  assert.equal(await pay(a, 'despido'), '1635.20')
  assert.equal(await pay(b, 'renuncia'), '817.60')
  assert.equal(await pay(c, 'renuncia'), undefined)
})

test('the final payment charges the whole balance of a loan', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  await ok(post(t, '/recurring', { employeeId: e, conceptId: await concept(t, 'PRESTAMO'), amount: '40.00', total: '100.00', startDate: '2026-05-01' }), 'loan')
  await paid(t, '2026-05', 1)
  const d = await calc(t, (await leave(t, e, { pendingDays: 0 })).id)
  assert.equal(amounts(d, e).PRESTAMO, '60.00')
  assert.ok(lineOf(d, e))
})
