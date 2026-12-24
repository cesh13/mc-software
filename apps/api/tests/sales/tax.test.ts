import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCode, ok, setup, today } from './helpers.js'

// Sales against the real VAT books, not the stand-in of the other tests.
const D = '/api/sales/documents'
const month = today.slice(0, 7)
const entries = async (t: any, book: string) => {
  const r = await ok(t, `/api/tax/entries?book=${book}&period=${month}`)
  return (r.items ?? r) as any[]
}

test('each kind of document lands in its VAT book, with the seal of Hacienda', async () => {
  const w = await setup({ tax: true })
  const c = await w.sold(w.sale())
  await w.sold(w.sale({ seriesId: w.series.F, condition: 'contado' }))
  await ok(w.t, `${D}/credit-notes`, { seriesId: w.series.NC, date: today, originalId: c.id, reason: 'devolucion', lines: [{ lineId: c.lines[0].id, quantity: '4' }] })
  const taxpayers = await entries(w.t, 'ventas_contribuyente')
  assert.deepEqual(taxpayers.map((e) => [e.documentTypeCode, e.amounts.taxable, e.amounts.vat]).sort(), [['03', '100.00', '13.00'], ['05', '40.00', '5.20']])
  assert.ok(taxpayers.every((e) => e.seal))
  const consumers = await entries(w.t, 'ventas_consumidor')
  assert.deepEqual(consumers.map((e) => e.documentTypeCode), ['01'])
})

test('a closed VAT month refuses the sale and the late void, and nothing is left half done', async () => {
  const w = await setup({ tax: true })
  const doc = await w.sold(w.sale())
  await ok(w.t, `/api/tax/periods/${month}/close`, {})
  const late = await w.t.request(`${D}/${doc.id}/void`, { body: { reason: 'Datos equivocados' } })
  assertCode(late, 'period_closed')
  assert.match(late.json.error, /cerrad/i)
  assertCode(await w.sell(w.sale()), 'period_closed')
  const after = await ok(w.t, `${D}/${doc.id}`)
  assert.deepEqual([after.isVoid ?? after.voidedAt ?? null, after.dteState], [doc.isVoid ?? null, 'aceptado'])
})
