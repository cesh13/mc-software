import assert from 'node:assert/strict'
import { test } from 'node:test'
import { closeMonth, create, entryLines, get, ok, pay, post, provide, read, setup } from './helpers.js'

const bank = (id: string, path = '') => `/api/banking/documents/${id}${path}`

test('un cheque de Bancos paga varios comprobantes en una sola partida', async () => {
  const f = await setup()
  const a = await create(f, { post: true })
  const b = await create(f, { post: true })
  const open = await ok(f.t.request(`/api/banking/documents/payables/${f.s1}`), 'open')
  assert.deepEqual([open.active, open.documents.length], [true, 2])
  const ch = await ok(pay(f, [{ documentId: a.id, amount: '113.00' }, { documentId: b.id, amount: '40.00' }], '153.00'), 'cheque', 201)
  assert.deepEqual(entryLines(f.t, ch.entry.entryId), ['210101 153.00 0.00', '110101 0.00 153.00'])
  assert.equal(ch.payments.length, 2)
  assert.equal((await read(f, a.id)).balance, '0.00')
  const x = await read(f, b.id)
  assert.deepEqual([x.balance, x.paid, x.movements[0].reference], ['73.00', '40.00', 'CH # 000101'])

  assert.equal((await pay(f, [{ documentId: b.id, amount: '73.01' }], '73.01')).json.code, 'exceeds_balance')
  assert.equal((await pay(f, [{ documentId: b.id, amount: '10.00' }], '12.00')).json.code, 'unbalanced')
  assert.equal((await pay(f, [{ documentId: b.id, amount: '10.00' }], '10.00', { partyId: f.s2 })).json.code, 'other_supplier')
  assert.equal((await pay(f, [{ documentId: b.id, amount: '10.00' }], '10.00', { date: '2026-10-04' })).json.code, 'payment_before_document')

  // Correcting the cheque applies the payment again; voiding it gives the balance back.
  const body = { accountId: f.a, typeId: f.types.check, date: '2026-10-21', amount: '100.00', payeeName: 'P1', partyId: f.s1, payments: [{ documentId: a.id, amount: '100.00' }] }
  const e = await ok(f.t.request(bank(ch.id), { method: 'PUT', body }), 'edit')
  assert.deepEqual([e.payments.length, (await read(f, a.id)).balance, (await read(f, b.id)).balance], [1, '13.00', '113.00'])
  const renamed = await ok(f.t.request(bank(ch.id, '/number'), { method: 'POST', body: { number: '900' } }), 'number')
  assert.equal(renamed.payments[0].amount, '100.00')
  assert.equal((await read(f, a.id)).movements[0].reference, 'CH # 900')
  await ok(f.t.request(bank(ch.id, '/void'), { method: 'POST', body: { reason: 'Error' } }), 'void')
  assert.equal((await read(f, a.id)).balance, '113.00')
})

test('cheque anulado tras cerrar el mes: el saldo vuelve en la fecha del reverso', async () => {
  const f = await setup()
  const a = await create(f, { post: true })
  const ch = await ok(pay(f, [{ documentId: a.id, amount: '113.00' }], '113.00'), 'cheque', 201)
  closeMonth(f.t, '2026-10', ['gl', 'ap', 'banking'])
  await ok(f.t.request(bank(ch.id, '/void'), { method: 'POST', body: { reason: 'Extraviado', date: '2026-11-09' } }), 'void')
  const aging = async (at: string) => (await ok(get(f.t, `/reports/aging?at=${at}`), 'aging')).total
  assert.deepEqual([await aging('2026-10-19'), await aging('2026-10-31'), await aging('2026-11-30')], ['113.00', '0.00', '113.00'])
  const control = await ok(get(f.t, '/reports/control?at=2026-11-30'), 'control')
  assert.equal(control.rows[0].difference, '0.00')
})

test('abono por fuera: con contrapartida contabiliza, sin ella exige motivo', async () => {
  const f = await setup()
  const a = await create(f, { post: true })
  const body = { partyId: f.s1, date: '2026-10-22', reference: 'Compensación', applications: [{ documentId: a.id, amount: '13.00' }] }
  assert.equal((await post(f.t, '/payments', body)).status, 400)
  const p = await ok(post(f.t, '/payments', { ...body, counterAccountId: f.acc.expense }), 'manual', 201)
  await ok(post(f.t, '/payments', { ...body, reason: 'Pagado antes de iniciar' }), 'outside', 201)
  assert.equal((await read(f, a.id)).balance, '87.00')
  const entry = f.t.sqlite.prepare('select gl_entry_id from ap_payments where id = ?').pluck().get(p.id) as string
  assert.deepEqual(entryLines(f.t, entry), ['210101 13.00 0.00', '5101 0.00 13.00'])
  await ok(post(f.t, `/payments/${p.id}/void`, { reason: 'No procede' }), 'void')
  assert.equal((await read(f, a.id)).balance, '100.00')
})

test('quedan, antigüedad, programación, estado de cuenta y documentos sin provisionar', async () => {
  const f = await setup()
  const a = await create(f, { dueDate: '2026-10-20' })
  const b = await create(f, { dueDate: '2099-01-07', taxable: '50.00', vat: '6.50', post: true })
  const q = await ok(post(f.t, '/quedans', { partyId: f.s1, date: '2026-10-10', payOn: '2026-10-30', documentIds: [a.id, b.id] }), 'quedan', 201)
  assert.deepEqual([q.number, q.total], ['000001', '169.50'])
  assert.equal((await post(f.t, '/quedans', { partyId: f.s1, date: '2026-10-10', payOn: '2026-10-30', documentIds: [a.id] })).json.code, 'already_in_quedan')
  await ok(post(f.t, `/quedans/${q.id}/void`, { reason: 'Cambio de fecha' }), 'void quedan')

  const ag = await ok(get(f.t, '/reports/aging?at=2026-11-30'), 'aging')
  assert.deepEqual(ag.labels, ['Por vencer', '1-30', '31-60', '61-90', '91-120', '121 o más'])
  assert.deepEqual(ag.rows[0].buckets, ['56.50', '0.00', '113.00', '0.00', '0.00', '0.00'])
  const weeks = await ok(get(f.t, '/reports/schedule'), 'schedule')
  assert.deepEqual(weeks.map((w: any) => [w.overdue, w.weekEnding === '2099-01-09', w.total]), [[true, false, '113.00'], [false, true, '56.50']])
  const control = await ok(get(f.t, '/reports/control?at=2026-10-31'), 'control')
  assert.deepEqual([control.rows[0].documents, control.rows[0].ledger, control.unposted], ['169.50', '56.50', '113.00'])
  assert.equal((await ok(get(f.t, '/documents?view=unposted'), 'unposted')).length, 1)
  assert.equal((await ok(get(f.t, '/suppliers'), 'suppliers'))[0].balance, '169.50')
  const opening = await create(f, { isOpening: true, costLines: [] })
  assert.deepEqual([opening.posted, opening.entry], [true, null])
  assert.equal((await provide(f, [opening.id])).json.code, 'already_posted')
  const st = await ok(get(f.t, `/reports/statement?partyId=${f.s1}&from=2026-10-01&to=2026-10-31`), 'statement')
  assert.equal(st.closing, '282.50')
})

test('sin Cuentas por pagar activo, Bancos sigue funcionando con contrapartida manual', async () => {
  const f = await setup()
  await ok(f.t.request('/api/empresa-modules/empresa-test/accounts-payable', { method: 'PUT', body: { enabled: false } }), 'off')
  assert.deepEqual((await ok(f.t.request(`/api/banking/documents/payables/${f.s1}`), 'open')), { active: false, documents: [] })
  assert.equal((await pay(f, [{ documentId: 'x', amount: '1.00' }], '1.00')).json.code, 'service_unavailable')
  const d = await ok(pay(f, [], '5.00', { lines: [{ accountId: f.acc.expense, debit: '5.00' }] }), 'plain', 201)
  assert.equal(d.amount, '5.00')
})
