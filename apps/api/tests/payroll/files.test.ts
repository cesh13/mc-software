import { test } from 'node:test'
import assert from 'node:assert/strict'
import { employee, get, ok, paid, post, setup, type App } from './helpers.js'

const file = (t: App, body: Record<string, unknown>) => ok(post(t, '/reports/files', body), 'file', 200)
const person = { firstName: 'José', secondName: 'Luis', firstSurname: 'Peña', docNumber: '01234567-8', nit: '0614-010190-101-1', isssNumber: '123456789', bankAccount: '00-1122', email: 'jose@example.com' }

async function month() {
  const t = await setup()
  const e = await employee(t, 'E1', '1200.00', person)
  const first = await paid(t, '2026-08', 1)
  await paid(t, '2026-08', 2)
  return { t, e, first }
}

test('Planilla Única: 21 columns, no header, the whole month in one row', async () => {
  const { t } = await month()
  const f = await file(t, { kind: 'planilla_unica', period: '2026-08' })
  const rows = f.content.trim().split('\r\n').map((r: string) => r.split(','))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].length, 21)
  assert.deepEqual(rows[0].slice(2), ['082026', '001', '012345678', '01', '123456789', 'COF', 'JOSÉ', 'LUIS', 'PEÑA', '', '', '1200.00', '0.00', '0.00', '30', '8', '0', '00', '00'])
  assert.ok(f.warnings.some((w: string) => /número patronal/.test(w)))
})

test('F910: 51 columns in cents; the year adds up', async () => {
  const { t } = await month()
  const f = await file(t, { kind: 'f910', year: 2026 })
  const row = f.content.trim().split(';')
  assert.equal(row.length, 51)
  // Income tax 48.18 + 49.38; ISSS 30.00; AFP 87.00.
  assert.deepEqual([row[1], row[2], row[3], row[5], row[8], row[9]], ['06140101901011', '01', '120000', '9756', '3000', '8700'])
  assert.deepEqual(row.slice(14 + 7 * 3, 14 + 8 * 3), ['108300', '9756', '8700'])
  assert.equal(f.total, '97.56')
})

test('bank file and legal summary agree with the payroll', async () => {
  const { t, first } = await month()
  const f = await file(t, { kind: 'banco', runId: first.id })
  assert.equal(f.content.trim().split(';')[2], '490.32')
  assert.equal(f.total, first.net)
  const r = await ok(get(t, '/reports/legal?from=2026-08&to=2026-08'), 'legal', 200)
  assert.deepEqual([r.totals.gross, r.totals.isss, r.totals.afp, r.totals.renta, r.totals.isssEmployer, r.totals.net], ['1200.00', '30.00', '87.00', '97.56', '75.00', '985.44'])
  assert.equal((await post(t, '/reports/files', { kind: 'renta_mensual', period: '2026-07' })).status, 409)
})
