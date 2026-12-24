import assert from 'node:assert/strict'
import { test } from 'node:test'
import { account } from '../general-ledger/fixtures.js'
import { costState } from '../inventory/helpers.js'
import { closeMonth, create, entryLines, get, ok, pay, post, purchase, read, setSetting, setup } from './helpers.js'

// MS-10: the purchase receives the goods and one entry holds inventory, IVA and supplier.
async function withInventory() {
  const f = await setup(['inventory'])
  const inv = (path: string, body: unknown) => ok(f.t.request(`/api/inventory${path}`, { method: 'POST', body }), path, 201)
  const inventory = account(f.t, { code: '1104' })
  const warehouse = (await inv('/warehouses', { code: '1', name: 'Bodega' })).id as string
  const group = (await inv('/groups', { code: 'G', name: 'Mercadería', inventoryAccountId: inventory, cogsAccountId: f.acc.expense })).id
  const item = (await inv('/items', { code: 'A', name: 'Producto A', groupId: group })).id as string
  const type = (await inv('/movement-types', { code: 'EC', name: 'Compra', direction: 'in', kind: 'compra' })).id
  await setSetting(f.t, 'ap', 'purchaseMovementTypeId', type)
  const line = (quantity: string, total: string) => ({ itemId: item, warehouseId: warehouse, quantity, total })
  return { ...f, item, warehouse, line }
}

test('compra con mercadería: existencia, IVA y proveedor en una sola partida', async () => {
  const f = await withInventory()
  // 3 units for 100.00 do not divide exactly: the invoice total is kept to the cent.
  const d = await create(f, { taxable: '110.00', vat: '14.30', stockLines: [f.line('3', '100.00')], costLines: [{ accountId: f.acc.expense, amount: '10.00' }] })
  assert.deepEqual(entryLines(f.t, d.entry.entryId), ['5101 10.00 0.00', '1104 100.00 0.00', '110901 14.30 0.00', '210101 0.00 124.30'])
  assert.deepEqual(costState(f.t, f.item), { quantity: '3.00000', value: '100.00', avg: '33.33333' })
  assert.equal(f.t.sqlite.prepare("select count(*) from gl_journal_entries where source = 'inventario'").pluck().get(), 0)
  assert.deepEqual([d.hasStock, d.posted, d.editable], [true, true, false])

  assert.equal((await post(f.t, `/provisions/${d.batchId}/void`, { reason: 'x' })).json.code, 'provision_with_stock')
  const ch = await ok(pay(f, [{ documentId: d.id, amount: '124.30' }], '124.30'), 'pay', 201)
  assert.equal((await post(f.t, `/documents/${d.id}/void`, { reason: 'x' })).json.code, 'document_has_movements')
  await ok(f.t.request(`/api/banking/documents/${ch.id}/void`, { method: 'POST', body: { reason: 'x' } }), 'void cheque')
  await ok(post(f.t, `/documents/${d.id}/void`, { reason: 'Devuelta completa' }), 'void')
  assert.equal(costState(f.t, f.item).quantity, '0.00000')
  assert.equal(f.t.sqlite.prepare('select is_active from gl_journal_entries where id = ?').pluck().get(d.entry.entryId), 0)
})

test('si algo falla no queda ni existencia ni partida ni comprobante', async () => {
  const f = await withInventory()
  assert.equal((await post(f.t, '/documents', purchase(f, { stockLines: [f.line('1', '60.00')], costLines: [] }))).json.code, 'costs_unbalanced')
  await setSetting(f.t, 'ap', 'vatAccountId', null)
  assert.equal((await post(f.t, '/documents', purchase(f, { stockLines: [f.line('1', '100.00')], costLines: [] }))).json.code, 'tax_account_missing')
  assert.equal(costState(f.t, f.item), undefined)
  assert.equal((await ok(get(f.t, '/documents'), 'list')).length, 0)
})

test('anular la compra en mes cerrado reversa existencia y partida el mismo día', async () => {
  const f = await withInventory()
  const d = await create(f, { stockLines: [f.line('2', '100.00')], costLines: [] })
  closeMonth(f.t, '2026-10', ['gl', 'ap', 'inventory'])
  await ok(post(f.t, `/documents/${d.id}/void`, { reason: 'Devuelta', date: '2026-11-04' }), 'void')
  assert.equal(costState(f.t, f.item).quantity, '0.00000')
  const reversal = f.t.sqlite.prepare('select date from gl_journal_entries where reverses_entry_id = ?').pluck().get(d.entry.entryId)
  assert.equal(reversal, '2026-11-04')
  assert.equal((await read(f, d.id)).reversedOn, '2026-11-04')
})
