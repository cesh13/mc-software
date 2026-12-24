import assert from 'node:assert/strict'
import { test } from 'node:test'
import { account, entry } from '../general-ledger/fixtures.js'
import { check, deposit, get, ok, post, send, setup, type Fix } from './helpers.js'

const create = (f: Fix, body: unknown) => ok(post(f.t, '/documents', body), 'document', 201)
const rec = (f: Fix, period: string, accountId = f.a) => ok(get(f.t, `/reconciliation?accountId=${accountId}&period=${period}`), 'rec')
const save = (f: Fix, period: string, statementBalance: string, documentIds: string[], accountId = f.a) =>
  send(f.t, 'PUT', '/reconciliation', { accountId, period, statementBalance, documentIds })

test('conciliación: tránsito, cierre en cero y mes anterior reproducible', async () => {
  const f = await setup()
  const c1 = await create(f, check(f, '100.00'))
  const c2 = await create(f, check(f, '30.00'))
  const r1 = await create(f, deposit(f, '50.00'))
  // Books 920; the bank has not paid c2 yet, so it shows 950.
  let r = await ok(save(f, '2026-10', '940.00', [c1.id, r1.id]), 'save')
  assert.deepEqual([r.bookBalance, r.outstandingOut, r.outstandingIn, r.difference], ['920.00', '30.00', '0.00', '10.00'])
  const q = { accountId: f.a, period: '2026-10' }
  assert.equal((await post(f.t, '/reconciliation/close', q)).json.code, 'reconciliation_difference')
  r = await ok(save(f, '2026-10', '950.00', [c1.id, r1.id]), 'save')
  assert.equal(r.difference, '0.00')
  await ok(post(f.t, '/reconciliation/close', q), 'close')
  assert.equal((await save(f, '2026-10', '1.00', [])).json.code, 'reconciliation_closed')
  // A reconciled document is frozen.
  assert.equal((await post(f.t, `/documents/${c1.id}/void`, { reason: 'x' })).json.code, 'document_reconciled')

  const nov = await rec(f, '2026-11')
  assert.deepEqual(nov.rows.map((x: any) => x.documentId), [c2.id])
  await ok(save(f, '2026-11', '920.00', [c2.id]), 'november')
  assert.equal((await save(f, '2026-11', '920.00', [c1.id])).json.code, 'document_not_available')
  // October still reads as it was closed.
  const again = await rec(f, '2026-10')
  assert.deepEqual([again.difference, again.outstandingOut, again.rows.length], ['0.00', '30.00', 3])

  assert.equal((await post(f.t, '/reconciliation/reopen', { ...q, reason: '' })).status, 400)
  assert.equal((await ok(post(f.t, '/reconciliation/reopen', { ...q, reason: 'Se marcó un cheque de más' }), 'reopen')).status, 'open')
  assert.equal((await save(f, '2026-10', '920.00', [c2.id])).json.code, 'already_reconciled')
})

test('una transferencia se concilia por separado en cada cuenta', async () => {
  const f = await setup()
  const d = await create(f, check(f, '200.00', { typeId: f.types.transfer, destAccountId: f.b, lines: [] }))
  const a = await ok(save(f, '2026-10', '800.00', [d.id]), 'origin')
  const b = await ok(save(f, '2026-10', '0.00', [], f.b), 'destination')
  assert.deepEqual([a.difference, b.difference, b.outstandingIn], ['0.00', '0.00', '200.00'])
  assert.equal(b.rows[0].direction, 'in')
})

test('movimientos de contabilidad sin documento: se listan y se registran sin otra partida', async () => {
  const f = await setup()
  const e = await entry(f.t, f.et.out, '2026-10', [{ a: f.acc.expense, d: '15.00' }, { a: f.acc.bank, c: '15.00', detail: 'Comisión' }])
  await create(f, check(f, '20.00'))
  const list = () => ok(get(f.t, `/reports/unlinked?accountId=${f.a}&from=2026-10-01&to=2026-10-31`), 'unlinked')
  const [line, ...rest] = await list()
  assert.equal(rest.length, 0)
  assert.deepEqual([line.entryId, line.out, line.detail], [e.id, '15.00', 'Comisión'])
  const body = { accountId: f.a, lineId: line.lineId, typeId: f.types.deposit }
  assert.equal((await post(f.t, '/documents/link', body)).json.code, 'direction_invalid')
  const entries = () => (f.t.sqlite.prepare('select count(*) n from gl_journal_entries').get() as { n: number }).n
  const before = entries()
  const d = await ok(post(f.t, '/documents/link', { ...body, typeId: f.types.debit }), 'link', 201)
  assert.equal(entries(), before)
  assert.deepEqual([d.isLinked, d.amount, d.entry.entryId, d.editable], [true, '15.00', e.id, false])
  assert.equal((await list()).length, 0)
  await ok(post(f.t, `/documents/${d.id}/void`, { reason: 'Registro equivocado' }), 'void link')
  assert.equal((await list()).length, 1)
  assert.equal(f.t.sqlite.prepare('select is_active a from gl_journal_entries where id = ?').pluck().get(e.id), 1)
})

test('disponibilidad con cheques posfechados y flujo por contrapartida', async () => {
  const f = await setup()
  await create(f, check(f, '100.00', { postDatedFor: '2026-11-15' }))
  await create(f, deposit(f, '60.00'))
  await create(f, check(f, '25.00', { typeId: f.types.transfer, destAccountId: f.b, lines: [] }))
  const [a] = await ok(get(f.t, '/reports/availability?from=2026-10-01&to=2026-10-31'), 'availability')
  assert.deepEqual([a.previous, a.in, a.out, a.balance, a.postDated, a.available], ['1000.00', '60.00', '125.00', '935.00', '100.00', '1035.00'])
  const flow = await ok(get(f.t, '/reports/cash-flow?from=2026-10-01&to=2026-10-31'), 'flow')
  assert.deepEqual(flow.map((x: any) => [x.accountCode, x.in, x.out]), [['4101', '60.00', '0.00'], ['5101', '0.00', '100.00']])
})

test('catálogos: sentido del tipo, cuenta contable de activo y cuenta con movimientos', async () => {
  const f = await setup()
  const type = await post(f.t, '/transaction-types', { code: 'X', name: 'x', kind: 'check', direction: 'in', entryTypeId: f.et.in })
  assert.equal(type.json.code, 'direction_invalid')
  const base = { bankId: f.bank, number: '9', name: 'n', kind: 'ahorros', openingDate: '2026-01-01' }
  assert.equal((await post(f.t, '/accounts', { ...base, glAccountId: f.acc.expense })).json.code, 'account_invalid')
  assert.equal((await post(f.t, '/accounts', { ...base, number: '001', glAccountId: f.acc.bank })).json.code, 'code_duplicate')
  await create(f, check(f, '1.00'))
  const other = account(f.t, { code: '110199' })
  assert.equal((await send(f.t, 'PATCH', `/accounts/${f.a}`, { glAccountId: other })).json.code, 'account_in_use')
  assert.equal((await send(f.t, 'PATCH', `/accounts/${f.a}`, { openingDate: '2026-10-10' })).json.code, 'opening_date_invalid')
  const renamed = await ok(send(f.t, 'PATCH', `/accounts/${f.a}`, { name: 'Planilla' }), 'rename')
  // Fields that were not sent keep their value, defaults included.
  assert.deepEqual([renamed.name, renamed.openingBalance], ['Planilla', '1000.00'])
})
