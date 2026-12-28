import { test } from 'node:test'
import assert from 'node:assert/strict'
import { consumer, get, mk, ok, purchase, put, sale, setup } from './helpers.js'

const NOV = 'from=2026-11&to=2026-11'

test('book of purchases: notes subtract and each group has its partial', async () => {
  const { t, supplier } = await setup()
  await mk(t, purchase('1', supplier))
  await mk(t, purchase('2', supplier, { classification: { costClass: '2' } }))
  await mk(t, purchase('3', supplier, { documentTypeCode: '05', amounts: { internalTaxable: '10.00', internalVat: '1.30' } }))
  await mk(t, purchase('4', supplier, { documentTypeCode: '06', amounts: { internalTaxable: '5.00', internalVat: '0.65' } }))
  const b = await ok(get(t, `/books/compras?${NOV}`))
  assert.deepEqual(b.groups.map((g: any) => [g.key, g.totals.taxableInternal]), [['C', '100.00'], ['G', '100.00'], ['D', '5.00'], ['N', '-10.00']])
  assert.deepEqual([b.totals.taxableInternal, b.totals.vatInternal, b.totals.total], ['195.00', '25.35', '220.35'])
})

test('consumidor final: VAT once on the total of each month', async () => {
  const { t, supplier } = await setup()
  for (let n = 1; n <= 3; n++) await mk(t, consumer(String(n), '10.00', { documentDate: `2026-11-0${n}` }))
  await mk(t, sale('1', supplier))
  const b = await ok(get(t, `/books/ventas_consumidor?${NOV}`))
  assert.equal(b.rows.length, 3)
  // By document it would be 3 x 1.15 = 3.45 as well; the month gives 30.00 - 26.55.
  assert.deepEqual(b.consumerVat, { vatRate: '13', gross: '30.00', net: '26.55', vat: '3.45' })
  // The book of contribuyentes closes with the same block.
  assert.equal((await ok(get(t, `/books/ventas_contribuyente?${NOV}`))).consumerVat.vat, '3.45')
  assert.equal((await get(t, '/books/nada?from=2026-11&to=2026-11')).status, 404)
  assert.equal((await get(t, '/books/compras?from=2026-12&to=2026-11')).status, 400)
})

test('summary of the month', async () => {
  const { t, supplier } = await setup()
  await mk(t, sale('1', supplier, { amounts: { taxable: '200.00', vat: '26.00', vatWithheld: '2.00' } }))
  await mk(t, consumer('1', '113.00'))
  await mk(t, purchase('1', supplier, { amounts: { internalTaxable: '100.00', internalVat: '13.00', vatPerceived: '1.00' } }))
  const s = await ok(get(t, '/summary?period=2026-11'))
  assert.equal(s.estimated, '23.00') // 26 + 13 - 13 - 2 - 1
  assert.deepEqual(s.counts, { compras: 1, ventas_contribuyente: 1, ventas_consumidor: 1, renta_retenida: 0 })
})

test('renta by person joins its book with the sujetos excluidos', async () => {
  const { t, supplier } = await setup()
  await ok(put(t, '/income/codes', { code: '11', name: 'Servicios sin dependencia laboral', rate: '10' }))
  assert.equal((await ok(get(t, '/income/codes'))).length, 1)
  await mk(t, {
    book: 'renta_retenida', documentDate: '2026-11-05', documentTypeCode: '99', documentClass: '1', number: '1', partyId: supplier, partySnapshot: {},
    incomeCode: '11', amounts: { incomeBase: '100.00', incomeTaxWithheld: '10.00' },
  })
  await mk(t, purchase('9', supplier, { documentTypeCode: '14', incomeCode: '11', documentDate: '2026-10-05', amounts: { excludedAmount: '50.00', incomeTaxWithheld: '5.00' } }))
  const [r, ...rest] = await ok(get(t, '/income/by-person?year=2026'))
  assert.equal(rest.length, 0)
  assert.deepEqual([r.base, r.withheld, r.monthsWithheld[9], r.monthsWithheld[10]], ['150.00', '15.00', '5.00', '10.00'])
})
