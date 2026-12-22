import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addUser } from '../general-ledger/fixtures.js'
import { costState, entryLines, get, item, mkDoc, post, setSetting, setup, type App, type Opts } from './helpers.js'

const put = (t: App, path: string, body: unknown, o: Opts = {}) => t.request('/api/inventory' + path, { method: 'PUT', body, ...o })

async function counting() {
  const s = await setup()
  const surplus = (await post(s.t, '/movement-types', {
    code: 'EA', name: 'Sobrante', direction: 'in', kind: 'ajuste', counterAccountId: s.acc.shrink,
  })).json.id as string
  await setSetting(s.t, 'countInTypeId', surplus)
  await setSetting(s.t, 'countOutTypeId', s.types.shrink)
  const open = async (over: Record<string, unknown> = {}) => {
    const r = await post(s.t, '/counts', { date: '2026-11-20', warehouseId: s.wh.a, ...over })
    assert.equal(r.status, 201, JSON.stringify(r.json))
    return r.json
  }
  // Counts by item code (and lot); null leaves a line uncounted.
  const count = async (sheet: any, qty: Record<string, string | null>) => {
    const lines = sheet.lines.filter((l: any) => l.itemCode + (l.lotNo ? `/${l.lotNo}` : '') in qty)
      .map((l: any) => ({ id: l.id, itemId: l.itemId, countedQty: qty[l.itemCode + (l.lotNo ? `/${l.lotNo}` : '')] }))
    const r = await put(s.t, `/counts/${sheet.id}/lines`, { lines })
    assert.equal(r.status, 200, JSON.stringify(r.json))
    return r.json
  }
  return { ...s, open, count }
}

test('approving a count creates the surplus and shortage documents with their entries, only once', async () => {
  const { t, wh, group, types, open, count } = await counting()
  const a = await item(t, 'A', group)
  const b = await item(t, 'B', group)
  const c = await item(t, 'C', group)
  for (const x of [a, b, c]) await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '10', unitCost: '2.00' }])
  // Movements after the count's date do not change what it is compared with.
  await mkDoc(t, types.out, wh.a, [{ itemId: a, quantity: '1' }], { date: '2026-11-25' })
  const sheet = await open()
  assert.deepEqual(sheet.lines.map((l: any) => [l.itemCode, l.systemQty, l.countedQty]), [
    ['A', '10.00000', null], ['B', '10.00000', null], ['C', '10.00000', null],
  ])
  const seen = await count(sheet, { A: '12', B: '7.5' })
  assert.deepEqual(seen.lines.map((l: any) => l.difference), ['2.00000', '-2.50000', null])

  const done = await post(t, `/counts/${sheet.id}/approve`)
  assert.equal(done.status, 200, JSON.stringify(done.json))
  assert.equal(done.json.status, 'aprobada')
  const inDoc = (await get(t, `/documents/${done.json.inDocument.id}`)).json
  const outDoc = (await get(t, `/documents/${done.json.outDocument.id}`)).json
  assert.deepEqual([inDoc.typeCode, inDoc.date, inDoc.totalCost, inDoc.reference], ['EA', '2026-11-20', '4.00', 'Toma física 000001'])
  assert.deepEqual([outDoc.typeCode, outDoc.totalCost], ['SA', '5.00'])
  assert.deepEqual(entryLines(t, inDoc.entry.entryId), [
    { code: '1104', debit: '4.00', credit: '0.00' }, { code: '5102', debit: '0.00', credit: '4.00' },
  ])
  assert.deepEqual(entryLines(t, outDoc.entry.entryId), [
    { code: '1104', debit: '0.00', credit: '5.00' }, { code: '5102', debit: '5.00', credit: '0.00' },
  ])
  // The line that was not counted is left alone.
  assert.equal(costState(t, c).quantity, '10.00000')
  // What it was compared with stays, although the stock is now the counted one.
  assert.deepEqual(done.json.lines.map((l: any) => [l.systemQty, l.difference]), [
    ['10.00000', '2.00000'], ['10.00000', '-2.50000'], ['10.00000', null],
  ])
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).json.code, 'count_not_open')
  assert.equal((await put(t, `/counts/${sheet.id}/lines`, { lines: [{ id: sheet.lines[0].id, itemId: a, countedQty: '1' }] })).json.code, 'count_not_open')
  assert.equal((t.sqlite.prepare('select count(*) as n from inv_documents').get() as { n: number }).n, 6)
})

test('a closed month blocks opening and approving, and nothing is written', async () => {
  const { t, wh, group, types, open, count } = await counting()
  const a = await item(t, 'A', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: a, quantity: '5', unitCost: '1.00' }])
  const sheet = await open()
  await count(sheet, { A: '4' })
  await post(t, '/periods/2026-11/close')
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).json.code, 'period_closed')
  assert.equal((await post(t, '/counts', { date: '2026-11-20', warehouseId: wh.a })).json.code, 'period_closed')
  assert.equal((await get(t, `/counts/${sheet.id}`)).json.status, 'abierta')
  assert.equal(costState(t, a).quantity, '5.00000')
})

test('an error in the second document rolls back the first', async () => {
  const { t, wh, group, types, open, count } = await counting()
  const a = await item(t, 'A', group)
  const b = await item(t, 'B', group)
  for (const x of [a, b]) await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '5', unitCost: '1.00' }])
  const sheet = await open()
  await count(sheet, { A: '6', B: '4' })
  await setSetting(t, 'countOutTypeId', null)
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).json.code, 'count_type_missing')
  assert.deepEqual([costState(t, a).quantity, costState(t, b).quantity], ['5.00000', '5.00000'])
  await setSetting(t, 'countOutTypeId', types.purchase)
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).json.code, 'count_type_invalid')
  await setSetting(t, 'countOutTypeId', types.shrink)
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).status, 200)
  assert.deepEqual([costState(t, a).quantity, costState(t, b).quantity], ['6.00000', '4.00000'])
})

test('lots are counted one by one; products found are added, without repeats or missing cost', async () => {
  const { t, wh, group, types, open, count } = await counting()
  const a = await item(t, 'A', group, { tracksLots: true })
  const fresh = await item(t, 'N', group)
  await mkDoc(t, types.purchase, wh.a, [
    { itemId: a, quantity: '3', unitCost: '1.00', lotNo: 'L1', expiresOn: '2027-01-31' },
    { itemId: a, quantity: '4', unitCost: '1.00', lotNo: 'L2' },
  ])
  const sheet = await open({ includeZero: true })
  assert.deepEqual(sheet.lines.map((l: any) => [l.itemCode, l.lotNo, l.expiresOn]), [['A', 'L1', '2027-01-31'], ['A', 'L2', null], ['N', null, null]])
  await count(sheet, { 'A/L1': '2', 'A/L2': '4' })
  const add = (line: Record<string, unknown>) => put(t, `/counts/${sheet.id}/lines`, { lines: [line] })
  assert.equal((await add({ itemId: a, countedQty: '1' })).json.code, 'lot_required')
  assert.equal((await add({ itemId: a, lotNo: 'L1', countedQty: '1' })).json.code, 'count_line_duplicate')
  assert.equal((await add({ itemId: a, lotNo: 'L3', countedQty: '-1' })).status, 400)
  assert.equal((await add({ itemId: a, lotNo: 'L3', countedQty: '1' })).json.lines[3].difference, '1.00000')
  await count(sheet, { N: '5' })
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).json.code, 'count_cost_missing')
  await mkDoc(t, types.purchase, wh.a, [{ itemId: fresh, quantity: '5', unitCost: '3.00' }])
  const done = await post(t, `/counts/${sheet.id}/approve`)
  assert.equal(done.status, 200, JSON.stringify(done.json))
  const stock = (await get(t, '/reports/stock?at=2026-11-30&lots=1')).json
  assert.deepEqual(stock.map((r: any) => [r.itemCode, r.lotNo, r.quantity]).sort(), [
    ['A', 'L1', '2.00000'], ['A', 'L2', '4.00000'], ['A', 'L3', '1.00000'], ['N', null, '5.00000'],
  ])
})

test('counting nothing cannot be approved; a discarded count is final; approving needs its permission', async () => {
  const { t, wh, group, types, open, count } = await counting()
  addUser(t, 'd1')
  const as = { role: 'digitador', userId: 'd1' }
  const a = await item(t, 'A', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: a, quantity: '5', unitCost: '1.00' }])
  const sheet = await open()
  assert.equal((await post(t, `/counts/${sheet.id}/approve`)).json.code, 'count_empty')
  // Counting exactly what the system has approves without documents.
  await count(sheet, { A: '5' })
  assert.equal((await post(t, `/counts/${sheet.id}/approve`, {}, as)).status, 403)
  const same = (await post(t, `/counts/${sheet.id}/approve`)).json
  assert.deepEqual([same.status, same.inDocument, same.outDocument], ['aprobada', null, null])
  const other = await post(t, '/counts', { date: '2026-11-20', warehouseId: wh.a }, as)
  assert.equal(other.status, 201)
  assert.equal(other.json.number, '000002')
  assert.equal((await post(t, `/counts/${other.json.id}/discard`, {}, as)).json.status, 'descartada')
  assert.equal((await post(t, `/counts/${other.json.id}/approve`)).json.code, 'count_not_open')
  assert.deepEqual((await get(t, '/counts')).json.map((r: any) => [r.number, r.status]), [['000002', 'descartada'], ['000001', 'aprobada']])
})
