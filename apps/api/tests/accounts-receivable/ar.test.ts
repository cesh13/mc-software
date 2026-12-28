import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCode, entryOf, ok, setup, today, type World } from '../sales/helpers.js'

const AR = '/api/accounts-receivable'
const day = (n: number) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10)
const pay = (w: World, over: Record<string, unknown> = {}) =>
  w.t.request(`${AR}/receipts`, { body: { partyId: w.customer, date: today, form: 'EF', amount: '100', ...over } })
const docs = (w: World, q = '') => ok(w.t, `${AR}/documents${q}`) as Promise<any[]>
const entryFor = (w: World, ref: string) =>
  entryOf(w.t, (w.t.sqlite.prepare('select id from gl_journal_entries where source_ref = ?').get(ref) as { id: string }).id)

test('receipt: several documents, the rest as an advance applied later', async () => {
  const w = await setup({ dte: false })
  await w.sold(w.sale())
  await w.sold(w.sale())
  const [b, a] = await docs(w)
  const r = await pay(w, { amount: '200', applications: [{ documentId: a.id, amount: '113' }, { documentId: b.id, amount: '50' }] })
  assert.equal(r.status, 201, JSON.stringify(r.json))
  assert.equal(r.json.unapplied, '37.00')
  assert.deepEqual(entryFor(w, r.json.id), ['1101 200.00 0.00', '1105 0.00 200.00'])
  assert.deepEqual((await docs(w)).map((x) => x.balance), ['63.00'])
  assertCode(await w.t.request(`${AR}/documents/apply`, { body: { creditType: 'receipt', creditId: r.json.id, date: today, applications: [{ documentId: b.id, amount: '40' }] } }), 'over_credit')
  await ok(w.t, `${AR}/documents/apply`, { creditType: 'receipt', creditId: r.json.id, date: today, applications: [{ documentId: b.id, amount: '37' }] })
  assert.equal((await docs(w))[0].balance, '26.00')
  await ok(w.t, `${AR}/receipts/${r.json.id}/void`, { reason: 'Recibo equivocado' })
  assert.deepEqual((await docs(w)).map((x) => x.balance), ['113.00', '113.00'])
})

test('a receipt never exceeds the balance nor pays another customer', async () => {
  const w = await setup({ dte: false })
  await w.sold(w.sale())
  const [d] = await docs(w)
  assertCode(await pay(w, { amount: '200', applications: [{ documentId: d.id, amount: '113.01' }] }), 'over_balance')
  assertCode(await pay(w, { partyId: await w.party('102'), applications: [{ documentId: d.id, amount: '1' }] }), 'other_party')
  assertCode(await pay(w, { date: day(-1), applications: [{ documentId: d.id, amount: '1' }] }), 'date_before_document')
  assert.equal((await ok(w.t, `${AR}/receipts`)).length, 0)
})

test('postdated check: in hand, not deposited early, rejected reopens the debt', async () => {
  const w = await setup({ dte: false })
  await w.sold(w.sale())
  const [d] = await docs(w)
  const check = { form: 'CH', amount: '113', bank: 'Banco de Prueba', checkNumber: '77', applications: [{ documentId: d.id, amount: '113' }] }
  const r = (await pay(w, { ...check, checkDate: day(5) })).json
  assert.deepEqual(entryFor(w, r.id), ['1103 113.00 0.00', '1105 0.00 113.00'])
  const deposit = (ids: string[]) => w.t.request(`${AR}/deposits`, { body: { date: today, accountId: w.acc.bank, receiptIds: ids } })
  assertCode(await deposit([r.id]), 'check_postdated')
  await ok(w.t, `${AR}/receipts/${r.id}/void`, { reason: 'Se cambia el cheque' })
  const now = (await pay(w, check)).json
  const dep = await deposit([now.id])
  assert.equal(dep.status, 201, JSON.stringify(dep.json))
  assert.deepEqual(entryFor(w, dep.json.id), ['1101 0.00 113.00', '1102 113.00 0.00'])
  assertCode(await deposit([now.id]), 'receipt_deposited')
  assertCode(await w.t.request(`${AR}/receipts/${now.id}/void`, { body: { reason: 'Error de captura' } }), 'receipt_deposited')
  assert.equal((await docs(w)).length, 0)
  await ok(w.t, `${AR}/receipts/${now.id}/reject`, { reason: 'Sin fondos' })
  assert.deepEqual(entryFor(w, `${now.id}:rechazo`), ['1102 0.00 113.00', '1105 113.00 0.00'])
  assert.equal((await docs(w))[0].balance, '113.00')
})

test('the control account always equals the open balances', async () => {
  const w = await setup({ dte: false })
  await w.sold(w.sale())
  const [d] = await docs(w)
  await pay(w, { amount: '150', applications: [{ documentId: d.id, amount: '60' }] })
  await ok(w.t, `${AR}/documents`, { kind: 'charge', partyId: w.customer, date: today, total: '12.50', concept: 'Interés por mora', counterAccountId: w.acc.salesF })
  await ok(w.t, `${AR}/documents`, { kind: 'credit', partyId: w.customer, date: today, total: '3', concept: 'Descuento por pronto pago', counterAccountId: w.acc.returns })
  const gl = w.t.sqlite.prepare(`select sum(l.debit) - sum(l.credit) b from gl_journal_lines l join coa_accounts a on a.id = l.account_id
    join gl_journal_entries e on e.id = l.entry_id where a.code = '1105' and e.is_active = 1`).get() as { b: number }
  const [row] = await ok(w.t, `${AR}/reports/aging?at=${today}`)
  assert.equal(Number(row.total), Math.round(gl.b * 100) / 100)
  const st = await ok(w.t, `${AR}/reports/statement?partyId=${w.customer}&from=${today}&to=${today}`)
  assert.deepEqual([st.opening, st.closing, st.rows.length], ['0.00', row.total, 4])
})

test('aging puts each balance in its bucket and due documents list the late ones', async () => {
  const w = await setup({ dte: false })
  await w.sold(w.sale({ creditDays: 0 }))
  await w.sold(w.sale({ creditDays: 30 }))
  const [row] = await ok(w.t, `${AR}/reports/aging?at=${day(45)}&base=vencimiento`)
  assert.deepEqual(row.buckets.slice(0, 2), ['113.00', '113.00'])
  const due = await ok(w.t, `${AR}/reports/due?at=${day(1)}&to=${day(1)}`)
  assert.deepEqual(due.map((x: any) => [x.daysLate, x.balance]), [[1, '113.00']])
})

test('cash of the month from one customer at the amount to report', async () => {
  const w = await setup({ dte: false })
  await w.set('accounts-receivable', 'cashReportAmount', '150')
  const cash = () => ok(w.t, `${AR}/reports/large-cash?from=${today}&to=${today}`)
  await pay(w)
  assert.equal((await cash()).rows.length, 0)
  await pay(w, { amount: '50' })
  assert.equal((await cash()).rows[0].amount, '150.00')
})

test('closed month refuses receipts; documents of a sale are voided from the sale', async () => {
  const w = await setup({ dte: false })
  await w.sold(w.sale())
  const [d] = await docs(w)
  assertCode(await w.t.request(`${AR}/documents/${d.id}/void`, { body: { reason: 'Error de captura' } }), 'document_from_sale')
  await ok(w.t, `${AR}/periods/${today.slice(0, 7)}/close`, {})
  assert.equal((await pay(w)).status, 409)
})
