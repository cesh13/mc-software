import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accId, addUser, auditActions, entry, entryType, get, newApp, post, standardChart } from './fixtures.js'

const COA = '/api/chart-of-accounts/accounts'
const why = { reason: 'Corrección de prueba' }

test('search by amount: line, range, side, total, voided, other empresa', async () => {
  const t = await newApp()
  standardChart(t)
  const pd = await entryType(t)
  const a = (c: string) => accId(t, c)
  const e1 = await entry(t, pd, '2026-01', [{ a: a('1101'), d: '100.10' }, { a: a('1102'), d: '0.20' }, { a: a('2101'), c: '100.30' }])
  await entry(t, pd, '2026-02', [{ a: a('4101'), d: '100.30' }, { a: a('1101'), c: '100.30' }])
  const gone = await entry(t, pd, '2026-03', [{ a: a('4101'), d: '100.30' }, { a: a('1101'), c: '100.30' }])
  await post(t, `/entries/${gone.id}/void`)
  const find = async (q: string) => {
    const r = await get(t, `/entries/by-amount?${q}`)
    assert.equal(r.status, 200, JSON.stringify(r.json))
    return r.json.hits as { entryId: string; accountCode: string | null; debit: string; credit: string }[]
  }
  assert.equal((await find('amount=100.30')).length, 3)
  assert.deepEqual((await find('amount=100.30&side=cargo')).map((h) => h.accountCode), ['4101'])
  assert.equal((await find('amount=100.30&includeVoided=1')).length, 5)
  assert.equal((await find(`amount=100.30&accountId=${a('1101')}`)).length, 1)
  assert.deepEqual((await find('amount=100.10&amountTo=100.20')).map((h) => h.debit), ['100.10'])
  assert.equal((await find('amount=0&amountTo=0.50')).length, 1)
  assert.equal((await find('amount=100.30&to=2026-01-31')).length, 1)
  const total = await find('amount=100.3&scope=total&to=2026-01-31')
  assert.deepEqual(total.map((h) => [h.entryId, h.accountCode, h.debit, h.credit]), [[e1.id, null, '100.30', '100.30']])
  assert.equal((await find(`amount=100.30&scope=total&accountId=${a('4101')}`)).length, 1)
  assert.equal((await get(t, '/entries/by-amount?amount=5&amountTo=4')).json.code, 'invalid_range')
  assert.equal((await get(t, '/entries/by-amount?amount=abc')).status, 400)
})

test('renumber an entry: free number, audit with reason, closed month and other-module entries', async () => {
  const t = await newApp()
  standardChart(t)
  const pd = await entryType(t)
  const lines = [{ a: accId(t, '1101'), d: '5.00' }, { a: accId(t, '2101'), c: '5.00' }]
  const one = await entry(t, pd, '2026-01', lines)
  const two = await entry(t, pd, '2026-01', lines)
  const go = (id: string, number: string, over = {}) => post(t, `/entries/${id}/renumber`, { number, ...why, ...over })
  assert.equal((await go(one.id, '2')).json.code, 'number_taken')
  await post(t, `/entries/${two.id}/void`)
  assert.equal((await go(one.id, '2')).json.code, 'number_taken') // voided numbers stay taken
  assert.equal((await go(one.id, '1')).json.code, 'number_unchanged')
  assert.equal((await go(one.id, '0')).status, 400)
  assert.equal((await go(one.id, '25', { reason: '' })).status, 400)
  const ok = await go(one.id, '25')
  assert.equal(ok.status, 200)
  assert.equal(ok.json.number, '000025')
  assert.equal(ok.json.lines.length, 2)
  assert.deepEqual(auditActions(t, one.id), ['crear', 'cambiar_numero'])
  const log = t.sqlite.prepare("select detail from core_audit_log where action = 'cambiar_numero'").get() as { detail: string }
  assert.deepEqual([JSON.parse(log.detail).from, JSON.parse(log.detail).to, JSON.parse(log.detail).reason], ['000001', '000025', why.reason])

  addUser(t, 'dig')
  assert.equal((await post(t, `/entries/${one.id}/renumber`, { number: '30', ...why }, { role: 'digitador', userId: 'dig' })).status, 403)
  t.sqlite.prepare("update gl_journal_entries set source = 'bancos', source_ref = 'x' where id = ?").run(one.id)
  assert.equal((await go(one.id, '30')).json.code, 'entry_not_editable')
  t.sqlite.prepare("update gl_journal_entries set source = 'manual' where id = ?").run(one.id)
  await post(t, '/periods/2026-01/close')
  assert.equal((await go(one.id, '30')).status, 409)
})

test('recode an account: balances follow it, sub-accounts optional, clashes rejected whole', async () => {
  const t = await newApp()
  standardChart(t)
  const pd = await entryType(t)
  await entry(t, pd, '2026-01', [{ a: accId(t, '1101'), d: '7.00' }, { a: accId(t, '2101'), c: '7.00' }])
  const go = (code: string, body: object) => t.request(`${COA}/${accId(t, code)}/recode`, { body: { ...why, ...body } })
  const codes = () => (t.sqlite.prepare('select code from coa_accounts order by code').all() as { code: string }[]).map((r) => r.code)
  const before = codes()
  assert.equal((await go('1101', { code: '1102' })).json.code, 'code_duplicate')
  assert.equal((await go('1101', { code: '1101' })).json.code, 'code_unchanged')
  assert.equal((await go('11', { code: '1234567890123', includeChildren: true })).json.code, 'code_too_long')
  assert.equal((await go('11', { code: '21', includeChildren: true })).json.code, 'code_duplicate')
  assert.deepEqual(codes(), before)

  assert.equal((await go('1101', { code: '1109' })).json.code, '1109')
  // '11' → '110': '1102' becomes '11002' and nothing collides on the way.
  assert.equal((await go('11', { code: '110', includeChildren: true })).status, 200)
  assert.ok(['110', '11009', '11002'].every((c) => codes().includes(c)))
  const tb = await get(t, '/reports/trial-balance?period=2026-01&onlyWithMovement=1')
  const row = (c: string) => tb.json.rows.find((r: { code: string }) => r.code === c)?.balance
  assert.deepEqual([row('11009'), row('110'), row('1')], ['7.00', '7.00', '7.00'])
  const n = t.sqlite.prepare("select count(*) n from core_audit_log where action = 'cambiar_codigo'").get() as { n: number }
  assert.equal(n.n, 4)
  addUser(t, 'dig')
  const denied = await t.request(`${COA}/${accId(t, '1')}/recode`, { body: { code: '9', ...why }, role: 'digitador', userId: 'dig' })
  assert.equal(denied.status, 403)
})
