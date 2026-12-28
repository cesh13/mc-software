import assert from 'node:assert/strict'
import { test } from 'node:test'
import { closeMonth, create, entryLines, get, note, ok, post, provide, purchase, read, send, setup } from './helpers.js'

test('compra con impuestos: total, vencimiento y partida al provisionar', async () => {
  const f = await setup()
  await ok(send(f.t, 'PUT', `/suppliers/${f.s1}`, { creditDays: 30, accountId: f.acc.payable2, expenseAccountId: f.acc.expense }), 'terms')
  const d = await create(f, {
    taxable: '200.00', exempt: '10.00', vat: '26.00', vatWithheld: '2.00', vatPerceived: '1.00', incomeTax: '3.00', otherCharge: '5.00', costLines: [],
  })
  assert.deepEqual([d.total, d.dueDate, d.posted, d.balance, d.costLines[0].amount], ['237.00', '2026-11-04', false, '237.00', '215.00'])
  await ok(provide(f, [d.id]), 'provision', 201)
  const p = await read(f, d.id)
  assert.deepEqual([p.posted, p.editable, p.entry.period], [true, false, '2026-10'])
  assert.deepEqual(entryLines(f.t, p.entry.entryId).sort(), [
    '110901 26.00 0.00', '110902 1.00 0.00', '210102 0.00 237.00', '210301 0.00 2.00', '210302 0.00 3.00', '5101 215.00 0.00',
  ])
})

test('provisión por lote o una por documento; anularla permite corregir', async () => {
  const f = await setup()
  const a = await create(f)
  const b = await create(f, { partyId: f.s2 })
  assert.equal((await ok(provide(f, [a.id, b.id]), 'batch', 201)).ids.length, 1)
  assert.equal((await provide(f, [a.id])).json.code, 'already_posted')
  assert.equal((await send(f.t, 'PUT', `/documents/${a.id}`, purchase(f))).json.code, 'document_posted')
  assert.equal((await post(f.t, `/documents/${a.id}/void`, { reason: 'x' })).json.code, 'provision_shared')
  const { batchId } = await read(f, a.id)
  await ok(post(f.t, `/provisions/${batchId}/void`, { reason: 'Error en montos' }), 'void batch')
  const e = await ok(send(f.t, 'PUT', `/documents/${a.id}`, purchase(f, { taxable: '50.00', vat: '6.50' })), 'edit')
  assert.deepEqual([e.total, e.posted], ['56.50', false])
  const each = await ok(provide(f, [a.id, b.id], { mode: 'documento' }), 'each', 201)
  assert.equal(each.ids.length, 2)
  const list = await ok(get(f.t, '/provisions'), 'list')
  assert.deepEqual(list.map((x: any) => x.status).sort(), ['posted', 'posted', 'voided'])
})

test('notas de crédito y débito mueven el saldo y su partida es la inversa', async () => {
  const f = await setup()
  const d = await create(f)
  assert.equal((await post(f.t, '/documents', note(f, f.docTypes.nc, d.id, '113.01'))).json.code, 'exceeds_balance')
  const nc = await ok(post(f.t, '/documents', note(f, f.docTypes.nc, d.id, '20.00', { post: true })), 'nc', 201)
  await ok(post(f.t, '/documents', note(f, f.docTypes.nd, d.id, '5.00')), 'nd', 201)
  assert.deepEqual(entryLines(f.t, nc.entry.entryId), ['5101 0.00 20.00', '210101 20.00 0.00'])
  const x = await read(f, d.id)
  assert.deepEqual([x.credits, x.debits, x.balance, x.movements.length], ['20.00', '5.00', '98.00', 2])
  assert.equal(nc.balance, '0.00')
  assert.equal((await post(f.t, `/documents/${d.id}/void`, { reason: 'x' })).json.code, 'document_has_movements')
  assert.equal((await post(f.t, '/documents', note(f, f.docTypes.nc, d.id, '1.00', { partyId: f.s2 }))).json.code, 'note_target_invalid')
})

test('reglas de captura', async () => {
  const f = await setup()
  const bad = async (over: Record<string, unknown>, code: string) =>
    assert.equal((await post(f.t, '/documents', purchase(f, over))).json.code, code)
  await bad({ costLines: [{ accountId: f.acc.expense, amount: '99.99' }] }, 'costs_unbalanced')
  await bad({ dueDate: '2026-10-01' }, 'due_invalid')
  await bad({ typeId: f.docTypes.nc }, 'note_target_required')
  await bad({ taxable: '0.00', vat: '0.00', costLines: [] }, 'total_invalid')
  await create(f, { number: '0077' })
  await bad({ number: '77' }, 'document_duplicate')
  await create(f, { number: '77', partyId: f.s2 })
  const open = await create(f, { costLines: [] })
  assert.equal((await provide(f, [open.id])).json.code, 'costs_unbalanced')
  assert.equal((await provide(f, [open.id], { date: '2026-10-01' })).json.code, 'date_before_document')
  closeMonth(f.t, '2026-10', ['ap'])
  await bad({}, 'period_closed')
})

test('anular una compra provisionada en un mes cerrado la reversa en otra fecha', async () => {
  const f = await setup()
  const d = await create(f, { post: true })
  closeMonth(f.t, '2026-10', ['gl', 'ap'])
  assert.equal((await post(f.t, `/documents/${d.id}/void`, { reason: 'Devuelta' })).json.code, 'void_date_required')
  const v = await ok(post(f.t, `/documents/${d.id}/void`, { reason: 'Devuelta', date: '2026-11-03' }), 'void')
  assert.deepEqual([v.status, v.reversedOn], ['voided', '2026-11-03'])
  const control = (at: string) => ok(get(f.t, `/reports/control?at=${at}`), 'control')
  const oct = await control('2026-10-31')
  assert.deepEqual([oct.rows[0].documents, oct.rows[0].difference, oct.unposted], ['113.00', '0.00', '0.00'])
  assert.deepEqual((await control('2026-11-30')).rows, [])
  const st = await ok(get(f.t, `/reports/statement?partyId=${f.s1}&from=2026-11-01&to=2026-11-30`), 'statement')
  assert.deepEqual([st.opening, st.totalPayments, st.closing], ['113.00', '113.00', '0.00'])
})
