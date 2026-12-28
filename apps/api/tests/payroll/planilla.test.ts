import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amounts, calc, close, concept, employee, lineOf, ok, paid, post, put, run, setup } from './helpers.js'

test('a fortnight below every ceiling, and one that pays income tax', async () => {
  const t = await setup()
  const low = await employee(t, 'E1', '600.00')
  const high = await employee(t, 'E2', '1200.00')
  const d = await calc(t, await run(t, '2026-08', 1))
  // 300 x 3 % = 9; x 7.25 % = 21.75; base 269.25 falls in the first bracket.
  assert.deepEqual(amounts(d, low), { SUELDO: '300.00', ISSS: '9.00', AFP: '21.75', ISSSP: '22.50', AFPP: '26.25', net: '269.25' })
  // Base 538.50: 30 + 20 % of (538.50 - 447.62) = 48.18.
  assert.deepEqual(amounts(d, high), { SUELDO: '600.00', ISSS: '18.00', AFP: '43.50', RENTA: '48.18', ISSSP: '45.00', AFPP: '52.50', net: '490.32' })
  assert.equal(d.net, '759.57')
  assert.equal(d.hasUnconfirmedParams, true)
})

test('the ISSS ceiling is of the month: the second fortnight charges what is missing', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '1200.00')
  await paid(t, '2026-08', 1)
  // 30.00 is the monthly maximum; 18.00 was charged. Employer 75.00 - 45.00.
  const x = amounts(await paid(t, '2026-08', 2), e)
  assert.equal(x.ISSS, '12.00')
  assert.equal(x.ISSSP, '30.00')
  assert.equal(x.RENTA, '49.38')
  assert.equal(x.net, '495.12')
})

test('INCAF starts at ten workers', async () => {
  const t = await setup()
  const ids: string[] = []
  for (let i = 0; i < 9; i++) ids.push(await employee(t, `E${i}`, '600.00'))
  const id = await run(t, '2026-08', 1)
  assert.equal(amounts(await calc(t, id), ids[0]!).INCAF, undefined)
  await employee(t, 'E9', '600.00')
  assert.equal(amounts(await calc(t, id), ids[0]!).INCAF, '3.00')
})

test('overtime, hours of an hourly employee, bonus and late arrival', async () => {
  const t = await setup()
  const m = await employee(t, 'E1', '600.00')
  const h = await employee(t, 'E2', '2.50', { payType: 'hora' })
  const id = await run(t, '2026-08', 1)
  const nov = (body: Record<string, unknown>) => ok(post(t, `/runs/${id}/novelties`, body), 'novelty')
  await nov({ employeeId: m, kind: 'hora_extra', overtimeCode: 'HED', quantity: '10' })
  await nov({ employeeId: m, kind: 'hora_extra', overtimeCode: 'HEN', quantity: '3' })
  await nov({ employeeId: m, kind: 'concepto', conceptId: await concept(t, 'BONO'), amount: '40.00' })
  await nov({ employeeId: h, kind: 'horas', quantity: '100' })
  await ok(post(t, '/absences', { employeeId: m, kind: 'tardanza', dateFrom: '2026-08-04', dateTo: '2026-08-04', minutes: 30 }), 'late')
  const d = await calc(t, id)
  const overtime = lineOf(d, m).items.filter((i) => i.code === 'HEXTRA').map((i) => i.amount)
  assert.deepEqual(overtime, ['50.00', '18.75'])
  const x = amounts(d, m)
  assert.equal(x.TARDANZA, '1.25')
  // Base 300 + 68.75 - 1.25 = 367.50; the bonus only adds to the income tax base.
  assert.equal(x.ISSS, '11.03')
  assert.equal(x.AFP, '26.64')
  assert.equal(lineOf(d, m).taxBase, '369.83')
  assert.equal(amounts(d, h).SUELDO, '250.00')
})

test('sick leave: the employer pays 75 % of the first three days', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  const leave = (kind: string, dateFrom: string, dateTo: string) =>
    ok(post(t, '/absences', { employeeId: e, kind, dateFrom, dateTo }), kind)
  await leave('incapacidad', '2026-08-05', '2026-08-10')
  await leave('permiso_con_pago', '2026-08-12', '2026-08-12')
  const x = amounts(await calc(t, await run(t, '2026-08', 1)), e)
  assert.equal(x.SUELDO, '180.00')
  assert.equal(x.INCAP, '45.00')
})

test('vacation is paid whole with its premium when it starts, and not twice', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  await ok(post(t, '/vacations', { employeeId: e, serviceFrom: '2025-01-15', serviceTo: '2026-01-14', startDate: '2026-08-10', days: 15 }), 'vacation')
  const first = amounts(await paid(t, '2026-08', 1), e)
  assert.deepEqual([first.SUELDO, first.VACACION, first.PRIMAVAC], ['180.00', '300.00', '90.00'])
  const second = amounts(await paid(t, '2026-08', 2), e)
  assert.deepEqual([second.SUELDO, second.VACACION], ['120.00', undefined])
})

test('hired in the middle of a fortnight: only the days since then', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00', { hireDate: '2026-02-20' })
  // 20 to 28 February is 11 days when the month has 30.
  assert.equal(amounts(await calc(t, await run(t, '2026-02', 2)), e).SUELDO, '220.00')
})

test('a loan stops when it is paid; a one-time discount is charged once', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  const rec = async (code: string, body: Record<string, unknown>) =>
    ok(post(t, '/recurring', { employeeId: e, conceptId: await concept(t, code), startDate: '2026-08-01', ...body }), code)
  await rec('PRESTAMO', { amount: '40.00', total: '100.00' })
  await rec('COOP', { amount: '5.00', schedule: 'unica' })
  const seen: (string | undefined)[][] = []
  for (const [p, f] of [['2026-08', 1], ['2026-08', 2], ['2026-09', 1], ['2026-09', 2]] as const) {
    const x = amounts(await paid(t, p, f), e)
    seen.push([x.PRESTAMO, x.COOP])
  }
  assert.deepEqual(seen, [['40.00', '5.00'], ['40.00', undefined], ['20.00', undefined], [undefined, undefined]])
})

test('services without employment relation: flat tax and no ISSS or AFP', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00', { isEventual: true })
  const f = await employee(t, 'E2', '600.00', { isEventual: true, isForeign: true })
  const d = await calc(t, await run(t, '2026-08', 1))
  assert.deepEqual(amounts(d, e), { SUELDO: '300.00', RENTA: '30.00', net: '270.00' })
  assert.equal(amounts(d, f).RENTA, '60.00')
})

test('June recalculates the income tax of the year', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '1200.00', { frequency: 'mensual', hireDate: '2026-01-01' })
  const bonus = await concept(t, 'BONO')
  for (const m of ['01', '02', '03', '04', '05']) {
    const id = await run(t, `2026-${m}`, 0)
    if (m === '03') await ok(post(t, `/runs/${id}/novelties`, { employeeId: e, kind: 'concepto', conceptId: bonus, amount: '500.00' }), 'bonus')
    const x = amounts(await calc(t, id), e)
    assert.equal(x.RENTA, m === '03' ? '197.55' : '97.55')
    await close(t, id)
  }
  // Year base 6 x 1083 + 500 = 6998: 360 + 20 % of 1626.56 = 685.31; withheld 587.75.
  const june = await paid(t, '2026-06', 0)
  assert.equal(amounts(june, e).RENTA, '97.56')
  assert.deepEqual(lineOf(june, e).warnings, [])
})

test('the recalculation warns about months it cannot see, until they are registered', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '1200.00', { frequency: 'mensual' })
  const id = await run(t, '2026-06', 0)
  const d = await calc(t, id)
  assert.match(lineOf(d, e).warnings.join(), /0 de 5 meses/)
  assert.equal(amounts(d, e).RENTA, undefined)
  await ok(put(t, `/employees/${e}/prior-income`, { year: 2026, taxable: '5415.00', withheld: '487.75' }), 'prior', 200)
  const again = await calc(t, id)
  assert.equal(amounts(again, e).RENTA, '97.56')
  assert.deepEqual(lineOf(again, e).warnings, [])
})
