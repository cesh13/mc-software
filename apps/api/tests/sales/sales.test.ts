import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCode, count, entryOf, ok, setup, stock, today } from './helpers.js'

test('crédito fiscal: totals, one balanced entry with cost, receivable, VAT book and electronic document', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale({}, [{ itemId: w.items.a, quantity: '10', unitPrice: '10', discountPct: '10' }]))
  assert.deepEqual([doc.taxable, doc.vat, doc.discount, doc.total, doc.vatWithheld], ['90.00', '11.70', '10.00', '101.70', '0.00'])
  assert.deepEqual(entryOf(w.t, doc.entryId), ['1104 0.00 60.00', '1105 101.70 0.00', '2102 0.00 11.70', '4101 0.00 90.00', '5101 60.00 0.00'])
  assert.equal(doc.dteState, 'aceptado')
  assert.equal(Number(stock(w.t, w.items.a)), 90)
  const [open] = await ok(w.t, '/api/accounts-receivable/documents')
  assert.deepEqual([open.balance, open.number], ['101.70', doc.number])
  const entry = w.book.entries.get(doc.id)!
  assert.deepEqual([entry.book, entry.amounts.taxable, entry.amounts.vat, entry.documentClass], ['ventas_contribuyente', '90.00', '11.70', '4'])
  assert.match(w.book.seals.get(doc.id)!, /^SIMULADO/)
})

test('large taxpayer: 1 % withheld from 100.00 and not below; on a factura over the amount without VAT', async () => {
  const w = await setup()
  const big = await w.party('102', { isLargeTaxpayer: true })
  const line = (q: string, p = '10') => [{ itemId: w.items.a, quantity: q, unitPrice: p }]
  const at = await w.sold(w.sale({ partyId: big }, line('10')))
  assert.deepEqual([at.vatWithheld, at.total], ['1.00', '112.00'])
  assert.ok(entryOf(w.t, at.entryId).includes('1106 1.00 0.00'))
  const below = await w.sold(w.sale({ partyId: big }, line('1', '99.99')))
  assert.equal(below.vatWithheld, '0.00')
  const f = await w.sold(w.sale({ partyId: big, seriesId: w.series.F }, line('10', '11.3')))
  assert.deepEqual([f.taxable, f.vat, f.vatWithheld, f.total], ['100.00', '13.00', '1.00', '112.00'])
})

test('factura to an anonymous customer: price with VAT, cash in the till, no receivable', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale({ seriesId: w.series.F, partyId: null, condition: 'contado' }, [
    { itemId: w.items.a, quantity: '3', unitPrice: '3.33' }, { itemId: w.items.b, quantity: '1', unitPrice: '0.05' }, { itemId: w.items.service, quantity: '1', unitPrice: '7.77' },
  ]))
  assert.equal(doc.total, '17.81')
  assert.deepEqual([doc.taxable, doc.vat], ['15.76', '2.05'])
  assert.deepEqual(entryOf(w.t, doc.entryId), ['1101 17.81 0.00', '1104 0.00 20.00', '2102 0.00 2.05', '4102 0.00 15.76', '5101 20.00 0.00'])
  assert.equal(count(w.t, 'ar_documents'), 0)
  assert.equal(w.book.entries.get(doc.id)!.amounts.taxableGross, '17.81')
})

test('factura of 25,000.00 or more: the customer must be identified; below it is not asked', async () => {
  const w = await setup()
  const at = (unitPrice: string, over = {}) =>
    w.sell(w.sale({ seriesId: w.series.F, partyId: null, condition: 'contado', ...over }, [{ itemId: w.items.service, quantity: '1', unitPrice }]))
  assertCode(await at('25000'), 'buyer_required', 400)
  assertCode(await at('25000', { customerName: 'Persona de Prueba' }), 'buyer_required', 400)
  for (const r of [await at('24999.99'), await at('25000', { customerName: 'Persona de Prueba', customerDocument: '01234567-8' })]) assert.ok(r.status < 300, JSON.stringify(r.json))
})

test('cash sale to a customer: charge and receipt at once, nothing owed', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale({ condition: 'contado', paymentCode: '01' }))
  assert.equal((await ok(w.t, '/api/accounts-receivable/documents')).length, 0)
  const [receipt] = await ok(w.t, '/api/accounts-receivable/receipts')
  assert.deepEqual([receipt.amount, receipt.form], ['113.00', 'EF'])
  await ok(w.t, `/api/sales/documents/${doc.id}/void`, { reason: 'Cliente desistió' })
  assert.equal((await ok(w.t, `/api/accounts-receivable/receipts/${receipt.id}`)).status, 'anulado')
})

test('export: no VAT, freight to its account, foreign customer required', async () => {
  const w = await setup()
  const E = { itemKind: '1', freight: '20', insurance: '5' }
  assertCode(await w.sell(w.sale({ seriesId: w.series.E, export: E })), 'party_not_foreign')
  const abroad = await w.party('103', { isForeign: true, nit: null, nrc: null, foreignId: 'GT-555', countryCode: 'GT' })
  const doc = await w.sold(w.sale({ seriesId: w.series.E, partyId: abroad, export: E }))
  assert.deepEqual([doc.vat, doc.total], ['0.00', '125.00'])
  assert.ok(entryOf(w.t, doc.entryId).includes('4105 0.00 25.00'))
  assert.equal(w.book.entries.get(doc.id)!.amounts.exportsInside, '125.00')
})

test('all or nothing: a failure at the last step leaves no number, stock, entry or electronic document', async () => {
  const w = await setup()
  w.book.fail = true
  const before = ['inv_movements', 'gl_journal_entries'].map((x) => count(w.t, x))
  assertCode(await w.sell(w.sale()), 'period_closed')
  for (const x of ['sal_documents', 'sal_lines', 'ar_documents', 'dte_documents']) assert.equal(count(w.t, x), 0, x)
  assert.deepEqual(['inv_movements', 'gl_journal_entries'].map((x) => count(w.t, x)), before)
  w.book.fail = false
  assert.equal(Number((await w.sold(w.sale())).number), 1)
})

test('the same clientRef sells once', async () => {
  const w = await setup()
  const body = w.sale({ clientRef: 'pantalla-0001' })
  const [a, b] = [await w.sold(body), await w.sold(body)]
  assert.equal(a.id, b.id)
  assert.equal(count(w.t, 'sal_documents'), 1)
})

test('refusals: no stock, missing lot, no NRC, wrong series, future date, closed month', async () => {
  const w = await setup()
  const line = (over: object) => [{ itemId: w.items.a, quantity: '1', unitPrice: '1', ...over }]
  assert.equal((await w.sell(w.sale({}, line({ quantity: '101' })))).status, 409)
  assertCode(await w.sell(w.sale({}, line({ itemId: w.items.lot }))), 'lot_required', 400)
  assertCode(await w.sell(w.sale({ partyId: await w.party('104', { nrc: null }) })), 'nrc_required')
  assertCode(await w.sell(w.sale({ seriesId: w.series.NC })), 'series_type', 400)
  assertCode(await w.sell(w.sale({ date: '2999-01-01' })), 'future_date', 400)
  await ok(w.t, `/api/sales/periods/${today.slice(0, 7)}/close`, {})
  assert.equal((await w.sell(w.sale())).status, 409)
  assert.equal(count(w.t, 'sal_documents'), 0)
})

test('credit: warns over the limit, blocks when suspended', async () => {
  const w = await setup()
  const terms = (o: object) => ok(w.t, `/api/accounts-receivable/customers/${w.customer}/terms`, { creditLimit: '100', creditDays: 15, ...o }, 'PUT')
  await terms({})
  assertCode(await w.sell(w.sale()), 'credit_warning')
  const doc = await w.sold(w.sale({ acceptCreditWarning: true, creditDays: null }))
  assert.equal(doc.dueDate, new Date(Date.parse(today) + 15 * 86_400_000).toISOString().slice(0, 10))
  await terms({ isSuspended: true })
  assertCode(await w.sell(w.sale({ acceptCreditWarning: true })), 'credit_blocked')
})

test('without receivables and electronic invoicing: cash only, printed document class', async () => {
  const w = await setup({ ar: false, dte: false })
  assertCode(await w.sell(w.sale()), 'receivables_off')
  const doc = await w.sold(w.sale({ condition: 'contado' }))
  assert.equal(doc.dteState, null)
  assert.ok(entryOf(w.t, doc.entryId).includes('1101 113.00 0.00'))
  assert.equal(w.book.entries.get(doc.id)!.documentClass, '1')
})

test('prices: list by date, general price, with VAT on a factura; last price charged', async () => {
  const w = await setup()
  await ok(w.t, `/api/sales/items/${w.items.a}`, { price: '9.99', tax: 'gravado', unitCode: '59' }, 'PUT')
  const ask = (type: string) => ok(w.t, `/api/sales/price?itemId=${w.items.a}&type=${type}&partyId=${w.customer}&date=${today}`)
  assert.equal((await ask('C')).price, '9.99')
  assert.equal((await ask('F')).price, '11.2887')
  const list = await ok(w.t, '/api/sales/price-lists', { code: 'M', name: 'Mayoreo' })
  const put = (price: string, validFrom: string) => ok(w.t, `/api/sales/price-lists/${list.id}/prices`, { itemId: w.items.a, price, validFrom }, 'PUT')
  await put('8', '2020-01-01')
  await put('7', '2999-01-01')
  await ok(w.t, `/api/accounts-receivable/customers/${w.customer}/terms`, { priceListId: list.id }, 'PUT')
  assert.equal((await ask('C')).price, '8')
  await w.sold(w.sale())
  assert.equal((await ask('C')).last.price, '10')
})
