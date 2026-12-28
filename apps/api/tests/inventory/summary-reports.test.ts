import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addUser } from '../general-ledger/fixtures.js'
import { get, item, mkDoc, post, setup } from './helpers.js'

test('movement summary: opening, in, out and closing agree with the valuation; voids and transfers do not inflate it', async () => {
  const { t, wh, group, types } = await setup()
  const x = await item(t, 'P1', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '10', unitCost: '2.00' }], { date: '2026-10-05' })
  await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '10', unitCost: '4.00' }])
  await mkDoc(t, types.out, wh.a, [{ itemId: x, quantity: '5' }])
  await mkDoc(t, types.transfer, wh.a, [{ itemId: x, quantity: '3' }], { destWarehouseId: wh.b })
  const wrong = await mkDoc(t, types.shrink, wh.a, [{ itemId: x, quantity: '1' }])
  assert.equal((await post(t, `/documents/${wrong.id}/void`, { reason: 'Error' })).status, 200)

  const url = '/reports/movement-summary?from=2026-11-01&to=2026-11-30'
  const all = (await get(t, url)).json
  const [row] = all.byItem
  assert.deepEqual([row.openingQty, row.inQty, row.outQty, row.closingQty], ['10.00000', '10.00000', '5.00000', '15.00000'])
  assert.deepEqual([row.openingValue, row.inValue, row.outValue, row.closingValue], ['20.00', '40.00', '15.00', '45.00'])
  assert.equal(all.totals.closingValue, (await get(t, '/reports/valuation?at=2026-11-30')).json.total)
  assert.deepEqual(all.byType.map((r: any) => [r.typeCode, r.documents, r.quantity, r.value]), [
    ['EC', 1, '10.00000', '40.00'], ['SA', 1, '0.00000', '0.00'], ['SV', 1, '5.00000', '15.00'], ['TR', 1, '3.00000', '9.00'],
  ])
  // In one warehouse the transfer is a movement like any other.
  const b = (await get(t, `${url}&warehouseId=${wh.b}`)).json.byItem[0]
  assert.deepEqual([b.openingQty, b.inQty, b.outQty, b.closingQty], ['0.00000', '3.00000', '0.00000', '3.00000'])
  // Without the cost permission there are quantities but no values.
  addUser(t, 's1')
  const plain = (await get(t, url, { role: 'supervisor', userId: 's1' }))
  assert.deepEqual([plain.status, plain.json.byItem?.[0].closingQty, plain.json.byItem?.[0].closingValue], [200, '15.00000', ''])
})

test('warnings: below minimum with what to buy, above maximum, at zero and without recent salidas', async () => {
  const { t, wh, group, types } = await setup()
  const low = await item(t, 'BAJO', group, { minQty: '10', maxQty: '50' })
  const high = await item(t, 'ALTO', group, { minQty: '1', maxQty: '5' })
  await item(t, 'CERO', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: low, quantity: '6', unitCost: '1' }, { itemId: high, quantity: '9', unitCost: '1' }], { date: '2026-06-01' })
  await mkDoc(t, types.transfer, wh.a, [{ itemId: low, quantity: '2' }], { destWarehouseId: wh.b })
  await mkDoc(t, types.out, wh.a, [{ itemId: low, quantity: '1' }])
  const alert = async (a: string, extra = '') => (await get(t, `/reports/alerts?at=2026-11-30&alert=${a}${extra}`)).json
  const [r] = await alert('bajo_minimo')
  assert.deepEqual([r.itemCode, r.quantity, r.suggested, r.lastIn, r.lastOut], ['BAJO', '5.00000', '45.00000', '2026-06-01', '2026-11-10'])
  const codes = async (a: string, extra = '') => (await alert(a, extra)).map((x: any) => x.itemCode)
  assert.deepEqual(await codes('sobre_maximo'), ['ALTO'])
  assert.deepEqual(await codes('en_cero'), ['CERO'])
  assert.deepEqual(await codes('negativa'), [])
  assert.deepEqual(await codes('sin_salidas', '&days=30'), ['ALTO'])
  assert.deepEqual(await codes('sin_salidas', '&days=5'), ['ALTO', 'BAJO'])
  assert.equal((await get(t, '/reports/alerts?at=2026-11-30&alert=otra')).status, 400)
})

test('expiry: lots with stock, the soonest first, also after moving them to another warehouse', async () => {
  const { t, wh, group, types } = await setup()
  const x = await item(t, 'MED', group, { tracksLots: true })
  await mkDoc(t, types.purchase, wh.a, [
    { itemId: x, quantity: '5', unitCost: '1', lotNo: 'L1', expiresOn: '2026-12-10' },
    { itemId: x, quantity: '5', unitCost: '1', lotNo: 'L2', expiresOn: '2026-11-20' },
    { itemId: x, quantity: '5', unitCost: '1', lotNo: 'L3', expiresOn: '2027-12-31' },
    { itemId: x, quantity: '5', unitCost: '1', lotNo: 'L4', expiresOn: '2026-11-15' },
  ])
  await mkDoc(t, types.transfer, wh.a, [{ itemId: x, quantity: '2', lotNo: 'L1' }], { destWarehouseId: wh.b })
  await mkDoc(t, types.out, wh.a, [{ itemId: x, quantity: '5', lotNo: 'L4' }])
  const rows = (await get(t, '/reports/expiry?at=2026-11-30&days=30')).json
  assert.deepEqual(rows.map((r: any) => [r.lotNo, r.warehouseCode, r.quantity, r.daysLeft]), [
    ['L2', '1', '5.00000', -10], ['L1', '1', '3.00000', 10], ['L1', '2', '2.00000', 10],
  ])
})
