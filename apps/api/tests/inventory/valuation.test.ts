import { test } from 'node:test'
import assert from 'node:assert/strict'
import { get, item, mkDoc, post, setup, type App } from './helpers.js'

const byAccount = async (t: App, query = '') =>
  (await get(t, `/reports/valuation?at=2026-11-30${query}`)).json.byAccount
    .map((r: any) => [r.accountCode, r.value, r.ledgerBalance, r.difference])

test('valuation matches the ledger after purchases, salidas and a void; a manual entry shows as a difference', async () => {
  const { t, acc, wh, group, types, entryTypeId } = await setup()
  const x = await item(t, 'P1', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '3', unitCost: '1.00' }])
  const second = await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '3', unitCost: '1.01' }])
  await mkDoc(t, types.out, wh.a, [{ itemId: x, quantity: '1' }])
  assert.deepEqual(await byAccount(t), [['1104', '5.02', '5.02', '0.00']])
  assert.equal((await post(t, `/documents/${second.id}/void`, { reason: 'Error' })).status, 200)
  assert.deepEqual(await byAccount(t), [['1104', '1.99', '1.99', '0.00']])

  const manual = await t.request('/api/general-ledger/entries', { body: {
    period: '2026-11', date: '2026-11-15', entryTypeId, concept: 'Ajuste a mano', status: 'aplicada',
    lines: [
      { accountId: acc.inventory, debit: '7.00', credit: '0.00' },
      { accountId: acc.opening, debit: '0.00', credit: '7.00' },
    ],
  } })
  assert.equal(manual.status, 201, JSON.stringify(manual.json))
  assert.deepEqual(await byAccount(t), [['1104', '1.99', '8.99', '-7.00']])
  // One group is only part of the account: nothing to compare.
  assert.deepEqual(await byAccount(t, `&groupId=${group}`), [['1104', '1.99', null, null]])
  // With no stock left the account still shows, because its balance is not zero.
  await mkDoc(t, types.out, wh.a, [{ itemId: x, quantity: '2' }])
  assert.deepEqual(await byAccount(t), [['1104', '0.00', '7.00', '-7.00']])
})
