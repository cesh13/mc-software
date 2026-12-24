import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addUser } from '../general-ledger/fixtures.js'
import { check, closeMonth, debit, deposit, entryLines, get, ok, post, send, setSetting, setup, type Fix } from './helpers.js'

const create = (f: Fix, body: unknown) => ok(post(f.t, '/documents', body), 'document', 201)
const balance = async (f: Fix, at: string, i = 0) => (await ok(get(f.t, `/reports/balances?at=${at}`), 'balances'))[i]

test('un cheque toma el número siguiente, contabiliza y baja el saldo', async () => {
  const f = await setup()
  const d = await create(f, check(f, '150.25'))
  assert.equal(d.number, '000101')
  assert.deepEqual(entryLines(f.t, d.entry.entryId), ['5101 150.25 0.00', '110101 0.00 150.25'])
  assert.equal((await ok(get(f.t, `/accounts/${f.a}`), 'account')).nextCheckNumber, '000102')
  assert.equal((await balance(f, '2026-10-31')).balance, '849.75')
  assert.equal((await balance(f, '2026-10-09')).balance, '1000.00')
  assert.equal(d.editable, true)
  assert.equal(d.manualLines.length, 1)
})

test('una remesa suma y la contrapartida debe cuadrar', async () => {
  const f = await setup()
  const d = await create(f, deposit(f, '80.00'))
  assert.deepEqual(entryLines(f.t, d.entry.entryId), ['110101 80.00 0.00', '4101 0.00 80.00'])
  const bad = await post(f.t, '/documents', check(f, '10.00', { lines: [debit(f.acc.expense, '9.00')] }))
  assert.equal(bad.json.code, 'unbalanced')
  assert.match(bad.json.error, /1\.00/)
  const none = await post(f.t, '/documents', check(f, '10.00', { lines: [] }))
  assert.equal(none.json.code, 'counterpart_missing')
  // Nothing of a rejected document stays, not even its number.
  assert.equal((await create(f, check(f, '10.00'))).number, '000101')
})

test('un número de cheque no se repite, ni anulado ni con otros ceros', async () => {
  const f = await setup()
  const d = await create(f, check(f, '10.00', { number: '500' }))
  await ok(post(f.t, `/documents/${d.id}/void`, { reason: 'Se arruinó' }), 'void')
  assert.equal((await post(f.t, '/documents', check(f, '10.00', { number: '000500' }))).json.code, 'number_duplicate')
  assert.equal((await post(f.t, '/documents', check(f, '10.00', { number: 'A1' }))).json.code, 'number_invalid')
  assert.equal((await create(f, check(f, '10.00'))).number, '501')
})

test('transferencia entre cuentas propias: un documento mueve las dos', async () => {
  const f = await setup()
  const d = await create(f, check(f, '300.00', { typeId: f.types.transfer, destAccountId: f.b, lines: [] }))
  assert.deepEqual(entryLines(f.t, d.entry.entryId), ['110102 300.00 0.00', '110101 0.00 300.00'])
  assert.equal((await balance(f, '2026-10-31', 0)).balance, '700.00')
  const dest = await balance(f, '2026-10-31', 1)
  assert.equal(dest.balance, '300.00')
  assert.equal(dest.difference, '0.00')
  const same = await post(f.t, '/documents', check(f, '5.00', { typeId: f.types.transfer, destAccountId: f.a, lines: [] }))
  assert.equal(same.json.code, 'dest_invalid')
})

test('el impuesto se suma al cargo del banco', async () => {
  const f = await setup()
  const body = check(f, '2000.00', { liofAmount: '5.00' })
  assert.equal((await post(f.t, '/documents', body)).json.code, 'liof_account_missing')
  await setSetting(f.t, 'banking', 'liofAccountId', f.acc.liof)
  const d = await create(f, body)
  assert.deepEqual(entryLines(f.t, d.entry.entryId), ['5101 2000.00 0.00', '5109 5.00 0.00', '110101 0.00 2005.00'])
  assert.equal((await balance(f, '2026-10-31')).balance, '-1005.00')
})

test('modificar conserva la partida; cambiar número exige su permiso y queda en bitácora', async () => {
  const f = await setup()
  const d = await create(f, check(f, '10.00'))
  const e = await ok(send(f.t, 'PUT', `/documents/${d.id}`, check(f, '12.00', { date: '2026-10-11' })), 'edit')
  assert.equal(e.entry.entryId, d.entry.entryId)
  assert.equal(e.amount, '12.00')
  assert.equal((await send(f.t, 'PUT', `/documents/${d.id}`, check(f, '12.00', { number: '700' }))).json.code, 'number_change')
  addUser(f.t, 'cap')
  assert.equal((await post(f.t, `/documents/${d.id}/number`, { number: '700' }, { role: 'capture', userId: 'cap' })).status, 403)
  const n = await ok(post(f.t, `/documents/${d.id}/number`, { number: '700' }), 'number')
  assert.equal(n.number, '700')
  assert.equal(n.entry.entryId, d.entry.entryId)
  const moved = await ok(send(f.t, 'PUT', `/documents/${d.id}`, check(f, '12.00', { date: '2026-11-03' })), 'other month')
  assert.equal(moved.entry.period, '2026-11')
})

test('anular: en mes abierto nunca contó; en mes cerrado se reversa en otra fecha', async () => {
  const f = await setup()
  const open = await create(f, check(f, '10.00'))
  await ok(post(f.t, `/documents/${open.id}/void`, { reason: 'Error' }), 'void')
  assert.equal((await balance(f, '2026-10-31')).balance, '1000.00')

  const d = await create(f, check(f, '40.00'))
  closeMonth(f.t, '2026-10', ['gl', 'banking'])
  assert.equal((await post(f.t, `/documents/${d.id}/void`, { reason: 'Extraviado' })).json.code, 'void_date_required')
  const v = await ok(post(f.t, `/documents/${d.id}/void`, { reason: 'Extraviado', date: '2026-11-05' }), 'void closed')
  assert.equal(v.reversedOn, '2026-11-05')
  assert.equal((await balance(f, '2026-10-31')).balance, '960.00')
  const nov = await balance(f, '2026-11-30')
  assert.equal(nov.balance, '1000.00')
  assert.equal(nov.difference, '-1000.00') // only the opening balance, which this ledger does not have
  const book = await ok(get(f.t, `/reports/book?accountId=${f.a}&from=2026-11-01&to=2026-11-30`), 'book')
  assert.deepEqual([book.opening, book.totalIn, book.closing, book.rows[0].reversal], ['960.00', '40.00', '1000.00', true])
  assert.equal((await post(f.t, '/documents', check(f, '1.00'))).json.code, 'period_closed')
})

test('bancos cerrado con contabilidad abierta: pide reabrir el mes de bancos', async () => {
  const f = await setup()
  const d = await create(f, check(f, '10.00'))
  closeMonth(f.t, '2026-10', ['banking'])
  const r = await post(f.t, `/documents/${d.id}/void`, { reason: 'x', date: '2026-11-01' })
  assert.equal(r.json.code, 'period_closed')
})

test('reglas de captura', async () => {
  const f = await setup()
  const bad = async (over: Record<string, unknown>, code: string) =>
    assert.equal((await post(f.t, '/documents', check(f, '10.00', over))).json.code, code)
  await bad({ date: '2026-09-30' }, 'date_before_opening')
  await bad({ payeeName: '' }, 'payee_required')
  await bad({ postDatedFor: '2026-10-10' }, 'post_dated_invalid')
  await bad({ destAccountId: f.b }, 'dest_invalid')
  await bad({ payments: [{ documentId: 'x', amount: '1.00' }] }, 'party_required')
  assert.equal((await post(f.t, '/documents', deposit(f, '5.00', { liofAmount: '1.00' }))).json.code, 'not_for_income')
  assert.equal((await post(f.t, '/documents', check(f, '0.00'))).status, 400)
})
