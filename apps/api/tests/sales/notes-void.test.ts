import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCode, count, entryOf, ok, setup, stock, today, type World } from './helpers.js'

const N = '/api/sales/documents'
const note = (w: World, doc: any, over: object = {}, line: object = {}) =>
  w.t.request(`${N}/credit-notes`, { body: { seriesId: w.series.NC, date: today, originalId: doc.id, reason: 'devolucion', lines: [{ lineId: doc.lines[0].id, quantity: '4', ...line }], ...over } })

test('credit note: returns stock at the original cost, gives back the 1 % in proportion and lowers the balance', async () => {
  const w = await setup()
  const big = await w.party('102', { isLargeTaxpayer: true })
  const doc = await w.sold(w.sale({ partyId: big }))
  const r = await note(w, doc)
  assert.equal(r.status, 201, JSON.stringify(r.json))
  assert.deepEqual([r.json.taxable, r.json.vat, r.json.vatWithheld, r.json.total], ['40.00', '5.20', '0.40', '44.80'])
  assert.deepEqual(entryOf(w.t, r.json.entryId), ['1104 24.00 0.00', '1105 0.00 44.80', '1106 0.00 0.40', '2102 5.20 0.00', '4104 40.00 0.00', '5101 0.00 24.00'])
  assert.equal(Number(stock(w.t, w.items.a)), 94)
  assert.equal((await ok(w.t, '/api/accounts-receivable/documents'))[0].balance, '67.20')
  assert.equal(r.json.dteState, 'aceptado')
  assertCode(await note(w, doc, {}, { quantity: '7' }), 'return_exceeds')
  const rest = await note(w, doc, {}, { quantity: '6' })
  assert.equal(rest.json.total, '67.20')
  assert.equal((await ok(w.t, '/api/accounts-receivable/documents')).length, 0)
  assertCode(await w.t.request(`${N}/${doc.id}/void`, { body: { reason: 'Error de captura' } }), 'has_notes')
})

test('credit note after collecting: the rest stays in the customer’s favour', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale({ condition: 'contado' }))
  await note(w, doc)
  const [credit] = await ok(w.t, '/api/accounts-receivable/documents')
  assert.deepEqual([credit.kind, credit.balance], ['credit_note', '45.20'])
})

test('rebaja moves no stock and never credits more than was sold', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale())
  const r = await note(w, doc, { reason: 'rebaja' }, { quantity: '10', unitPrice: '2' })
  assert.deepEqual([r.json.total, Number(stock(w.t, w.items.a))], ['22.60', 90])
  assertCode(await note(w, doc, { reason: 'rebaja' }, { quantity: '10', unitPrice: '8.01' }), 'credit_exceeds')
  assertCode(await note(w, doc, {}, { quantity: '10' }), 'credit_exceeds')
  assert.equal((await note(w, doc, {}, { quantity: '10', unitPrice: '8' })).status, 201)
})

test('damaged goods go to their own warehouse when there is one', async () => {
  const w = await setup()
  await w.set('sales', 'damagedWarehouseId', w.whBad)
  await note(w, await w.sold(w.sale()), { reason: 'averia' })
  const row = w.t.sqlite.prepare("select warehouse_id w from inv_movements where direction = 'in' order by rowid desc limit 1").get() as { w: string }
  assert.equal(row.w, w.whBad)
})

test('debit note: charges the customer, no stock; notes only correct a crédito fiscal', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale())
  const nd = (originalId: string) => w.t.request(`${N}/debit-notes`, { body: { seriesId: w.series.ND, date: today, originalId, lines: [{ description: 'Flete no cobrado', amount: '10' }] } })
  const r = await nd(doc.id)
  assert.equal(r.status, 201, JSON.stringify(r.json))
  assert.deepEqual(entryOf(w.t, r.json.entryId), ['1105 11.30 0.00', '2102 0.00 1.30', '4101 0.00 10.00'])
  const f = await w.sold(w.sale({ seriesId: w.series.F }))
  assertCode(await nd(f.id), 'original_type')
})

test('void: stock, entry, receivable, book and electronic document are undone; twice is refused', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale())
  const url = `${N}/${doc.id}/void`
  const gone = await ok(w.t, url, { reason: 'Error de cliente' })
  assert.deepEqual([gone.status, gone.dteState, Number(stock(w.t, w.items.a))], ['anulado', 'invalidado', 100])
  assert.equal((await ok(w.t, '/api/accounts-receivable/documents')).length, 0)
  assert.deepEqual(w.book.voided, [{ ref: doc.id, kind: 'anulado' }])
  assert.equal((w.t.sqlite.prepare('select is_active s from gl_journal_entries where id = ?').get(doc.entryId) as { s: number }).s, 0)
  assertCode(await w.t.request(url, { body: { reason: 'Error de cliente' } }), 'already_void')
})

test('void with a payment applied changes nothing', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale())
  const [open] = await ok(w.t, '/api/accounts-receivable/documents')
  await ok(w.t, '/api/accounts-receivable/receipts', { partyId: w.customer, date: today, form: 'EF', amount: '50', applications: [{ documentId: open.id, amount: '50' }] })
  const before = count(w.t, 'inv_movements')
  assertCode(await w.t.request(`${N}/${doc.id}/void`, { body: { reason: 'Error de cliente' } }), 'has_applications')
  assert.equal(count(w.t, 'inv_movements'), before)
  assert.equal((await ok(w.t, `${N}/${doc.id}`)).status, 'emitido')
})

test('void by error needs the replacement first', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale())
  const url = `${N}/${doc.id}/void`
  assertCode(await w.t.request(url, { body: { reason: 'Error de precio', kind: '1' } }), 'replacement_required')
  const other = await w.sold(w.sale())
  assert.equal((await ok(w.t, url, { reason: 'Error de precio', kind: '1', replacementId: other.id })).dteState, 'invalidado')
})

test('sales report: notes subtract, cost only with its permission', async () => {
  const w = await setup()
  await note(w, await w.sold(w.sale()))
  const report = (g: string) => ok(w.t, `/api/sales/reports/sales?from=${today}&to=${today}&group=${g}`)
  const [row] = await report('cliente')
  assert.deepEqual([row.taxable, row.vat, row.cost, row.profit], ['60.00', '7.80', '36.00', '24.00'])
  assert.equal((await report('producto'))[0].taxable, '60.00')
})
