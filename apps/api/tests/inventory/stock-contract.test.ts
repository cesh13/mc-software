import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db, ServiceContext, Stock } from '@accounting/shared/server'
import type { StockLine, StockPostRequest } from '@accounting/shared'
import { writeAudit } from '../../src/lib/audit.js'
import { costState, get, item, mkDoc, post, setup, type App } from './helpers.js'

// The stock contract (contratos.md §3) driven as a consumer module would:
// through the service registry, with a context on the consumer's transaction.
async function consumer() {
  const s = await setup()
  const { t, wh, group, types } = s
  const ret = (await post(t, '/movement-types', { code: 'DV', name: 'Devolución', direction: 'in', kind: 'otro' })).json.id as string
  const registry = t.directory.forActive(new Set(['chart-of-accounts', 'general-ledger', 'parties', 'inventory']))
  const stock = (db: Db = t.db, can?: ServiceContext['can']) => registry.require<Stock>('stock', {
    db, empresaId: t.empresaId, userId: 'seller', role: 'digitador', can,
    audit: (entry, tx) => writeAudit(tx ?? db, { userId: 'seller', empresaId: t.empresaId }, entry),
  })
  const x = await item(t, 'P1', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '10', unitCost: '2.00' }])
  const out = (quantity: string, over: Partial<StockLine> = {}): StockLine => ({ itemId: x, warehouseId: wh.a, direction: 'out', quantity, ...over })
  const sale = (over: Partial<StockPostRequest> = {}): StockPostRequest => ({
    source: 'ventas', sourceRef: 'fac-1', date: '2026-11-12', movementTypeId: types.out, reference: 'Factura 1', lines: [out('4')], ...over,
  })
  const giveBack = (sourceRef: string, quantity: string, returnOfMovementId: string): StockPostRequest =>
    ({ source: 'ventas', sourceRef, date: '2026-11-15', movementTypeId: ret, lines: [{ itemId: x, warehouseId: wh.a, direction: 'in', quantity, returnOfMovementId }] })
  return { ...s, stock, x, out, sale, giveBack }
}

const code = (fn: () => unknown) => {
  try { fn() } catch (e) { return (e as { code?: string }).code }
  return 'no_error'
}
const count = (t: App, table: string) => (t.sqlite.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n

test('post is idempotent by sourceRef, freezes the cost and never posts to the ledger', async () => {
  const { t, wh, types, stock, x, out, sale } = await consumer()
  const entries = count(t, 'gl_journal_entries')
  const first = stock().post(sale())
  assert.equal(first.totalCost, '8.00')
  assert.deepEqual(first.movements.map((r) => [r.lineIndex, r.unitCost, r.totalCost]), [[0, '2.00000', '8.00']])
  assert.deepEqual(stock().post(sale()), first)
  assert.deepEqual(stock().find({ source: 'ventas', sourceRef: 'fac-1' }), first)
  assert.equal(code(() => stock().post(sale({ lines: [out('5')] }))), 'already_posted')
  assert.equal(stock().onHand({ itemId: x, warehouseId: wh.a }), '6.00000')
  assert.equal(stock().averageCost(x), '2.00000')
  assert.equal(count(t, 'gl_journal_entries'), entries)
  // Selling everything and retrying: the retry finds no stock, but it is already done.
  const rest = sale({ sourceRef: 'fac-2', lines: [out('6')] })
  assert.deepEqual(stock().post(rest), stock().post(rest))
  // Inventory shows it, and leaves the void to its owner.
  const doc = (await get(t, `/documents/${first.documentId}`)).json
  assert.deepEqual([doc.source, doc.reference, doc.lines.length], ['ventas', 'Factura 1', 1])
  assert.equal((await post(t, `/documents/${first.documentId}/void`, { reason: 'x' })).json.code, 'document_from_other_module')
  // A purchase compares its cost too.
  const buy: StockPostRequest = {
    source: 'compras', sourceRef: 'com-1', date: '2026-11-12', movementTypeId: types.purchase,
    lines: [{ itemId: x, warehouseId: wh.b, direction: 'in', quantity: '1', unitCost: '3' }],
  }
  assert.deepEqual(stock().post(buy), stock().post(buy))
  assert.equal(code(() => stock().post({ ...buy, lines: [{ ...buy.lines[0]!, unitCost: '4' }] })), 'already_posted')
})

test('reverse gives back at the same cost, once; the document can be posted again', async () => {
  const { t, wh, types, stock, x, sale } = await consumer()
  stock().post(sale())
  await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '6', unitCost: '5.00' }])
  const ref = { source: 'ventas' as const, sourceRef: 'fac-1' }
  assert.equal(code(() => stock().reverse(ref, { date: '2026-11-01', reason: 'antes' })), 'invalid_date')
  const back = stock().reverse(ref, { date: '2026-11-20', reason: 'Factura anulada' })
  assert.deepEqual(back.movements.map((r) => [r.unitCost, r.totalCost]), [['2.00000', '8.00']])
  assert.deepEqual([costState(t, x).quantity, costState(t, x).value], ['16.00000', '50.00'])
  assert.equal(stock().find(ref), null)
  assert.equal(code(() => stock().reverse(ref, { date: '2026-11-20', reason: 'otra vez' })), 'stock_not_found')
  // At the average in force now.
  assert.equal(stock().post(sale()).movements[0]!.unitCost, '3.12500')
})

test('returns go back at the original cost, up to what was sold, and hold the sale', async () => {
  const { t, wh, types, stock, x, out, sale, giveBack } = await consumer()
  const sold = stock().post(sale({ lines: [out('3')] })).movements[0]!
  await mkDoc(t, types.purchase, wh.a, [{ itemId: x, quantity: '1', unitCost: '9.00' }])
  assert.equal(stock().post(giveBack('nc-1', '1', sold.movementId)).totalCost, '2.00')
  assert.equal(code(() => stock().post(giveBack('nc-2', '2.5', sold.movementId))), 'return_exceeds')
  const twice = giveBack('nc-2', '1.5', sold.movementId)
  assert.equal(code(() => stock().post({ ...twice, lines: [...twice.lines, ...twice.lines] })), 'return_exceeds')
  assert.equal(code(() => stock().reverse({ source: 'ventas', sourceRef: 'fac-1' }, { date: '2026-11-20', reason: 'x' })), 'has_returns')
  assert.equal(stock().post(giveBack('nc-2', '2', sold.movementId)).totalCost, '4.00')
  assert.equal(code(() => stock().post(giveBack('nc-3', '1', 'nope'))), 'return_invalid')
  assert.deepEqual([costState(t, x).quantity, costState(t, x).value], ['11.00000', '29.00'])
  for (const r of ['nc-1', 'nc-2']) stock().reverse({ source: 'ventas', sourceRef: r }, { date: '2026-11-20', reason: 'x' })
  assert.equal(stock().reverse({ source: 'ventas', sourceRef: 'fac-1' }, { date: '2026-11-20', reason: 'x' }).totalCost, '6.00')
})

test('partial returns add up to the original value to the cent', async () => {
  const { t, wh, group, types, stock, sale, giveBack } = await consumer()
  const y = await item(t, 'P2', group)
  await mkDoc(t, types.purchase, wh.a, [{ itemId: y, quantity: '3', unitCost: '0.33333' }])
  const sold = stock().post(sale({ lines: [{ itemId: y, warehouseId: wh.a, direction: 'out', quantity: '3' }] })).movements[0]!
  assert.equal(sold.totalCost, '1.00')
  const totals = ['a', 'b', 'c'].map((r) => {
    const req = giveBack(r, '1', sold.movementId)
    return stock().post({ ...req, lines: [{ ...req.lines[0]!, itemId: y }] }).totalCost
  })
  assert.deepEqual(totals, ['0.33', '0.33', '0.34'])
})

test('blocked: no stock (unless allowed with permission), closed month, wrong direction or source', async () => {
  const { t, wh, types, stock, x, out, sale } = await consumer()
  const docs = count(t, 'inv_documents')
  const big = sale({ lines: [out('11')] })
  assert.equal(code(() => stock().post(big)), 'insufficient_stock')
  assert.equal(code(() => stock().post({ ...big, allowNegative: true })), 'insufficient_stock')
  assert.equal(code(() => stock().post(sale({ lines: [out('6'), out('6')] }))), 'insufficient_stock')
  assert.equal(code(() => stock().post(sale({ lines: [out('1', { direction: 'in', unitCost: '1' })] }))), 'direction_invalid')
  assert.equal(code(() => stock().post(sale({ lines: [out('0')] }))), 'quantity_invalid')
  assert.equal(code(() => stock().post(sale({ lines: [] }))), 'no_lines')
  assert.equal(code(() => stock().post(sale({ source: 'inventario' as never }))), 'invalid_source')
  assert.equal(code(() => stock().post(sale({ movementTypeId: types.purchase, lines: [out('1', { direction: 'in' })] }))), 'cost_required')
  assert.equal(count(t, 'inv_documents'), docs)
  assert.equal(stock(t.db, (p) => p === 'inv.stock.negative').post({ ...big, allowNegative: true }).movements.length, 1)
  assert.equal(stock().onHand({ itemId: x, warehouseId: wh.a }), '-1.00000')
  stock().reverse({ source: 'ventas', sourceRef: 'fac-1' }, { date: '2026-11-12', reason: 'x' })

  stock().post(sale())
  await post(t, '/periods/2026-11/close')
  assert.equal(code(() => stock().post(sale({ sourceRef: 'fac-9' }))), 'period_closed')
  assert.equal(code(() => stock().reverse({ source: 'ventas', sourceRef: 'fac-1' }, { date: '2026-11-30', reason: 'x' })), 'period_closed')
  // A retry of what is already done, and a reversal in an open month, still work.
  assert.equal(stock().post(sale()).totalCost, '8.00')
  assert.equal(stock().reverse({ source: 'ventas', sourceRef: 'fac-1' }, { date: '2026-12-01', reason: 'x' }).totalCost, '8.00')
})

test('an error in the consumer after post leaves nothing written', async () => {
  const { t, stock, x, sale } = await consumer()
  const before = [count(t, 'inv_documents'), count(t, 'inv_movements'), count(t, 'core_audit_log')]
  assert.throws(() => t.db.transaction((tx) => {
    stock(tx as unknown as Db).post(sale())
    throw new Error('invoice failed after moving stock')
  }))
  assert.deepEqual([count(t, 'inv_documents'), count(t, 'inv_movements'), count(t, 'core_audit_log')], before)
  assert.equal(costState(t, x).quantity, '10.00000')
  const done = t.db.transaction((tx) => stock(tx as unknown as Db).post(sale()))
  assert.equal(done.totalCost, '8.00')
})
