import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '@accounting/shared/server'
import { books, codeOf, dteOf, get, ok, post, purchase, put, request, sale, setup, total } from './helpers.js'

const ref = { sourceModule: 'cxp', sourceRef: 'doc-1', book: 'compras' } as const

test('register is idempotent and updates the same line', async () => {
  const { t, supplier } = await setup()
  const first = books(t).register(request('doc-1', purchase('1', supplier)))
  assert.deepEqual(books(t).register(request('doc-1', purchase('1', supplier))), first)
  await ok(post(t, '/entries/classify', { ids: [first.taxEntryId], costClass: '2' }))
  // The origin does not know the classification: what was completed here stays.
  books(t).register(request('doc-1', purchase('1', supplier, { classification: null, amounts: { internalTaxable: '50.00', internalVat: '6.50' } })))
  const e = await ok(get(t, `/entries/${first.taxEntryId}`))
  assert.deepEqual([total(t), e.total, e.costClass], [1, '56.50', '2'])
  assert.deepEqual(books(t).find(ref), { taxEntryId: first.taxEntryId, period: '2026-11' })
})

test('lines of another module are changed there, and void with it', async () => {
  const { t, supplier } = await setup()
  const { taxEntryId } = books(t).register(request('doc-1', purchase('1', supplier)))
  assert.equal((await put(t, `/entries/${taxEntryId}`, purchase('2', supplier))).json.code, 'entry_from_other_module')
  assert.equal((await post(t, `/entries/${taxEntryId}/void`, { kind: 'error', reason: 'no va' })).json.code, 'entry_from_other_module')
  books(t).void(ref, 'anulada en compras')
  assert.equal(books(t).find(ref), null)
  assert.equal(codeOf(() => books(t).void(ref, 'otra vez')), 'not_found')
  // Registered again after the void: a new line.
  assert.notEqual(books(t).register(request('doc-1', purchase('1', supplier))).taxEntryId, taxEntryId)
})

test("a failure of the consumer takes the tax line with it", async () => {
  const { t, supplier } = await setup()
  assert.throws(() => t.db.transaction((tx) => {
    books(t, tx as unknown as Db).register(request('doc-1', purchase('1', supplier)))
    throw new Error('consumer failed')
  }), /consumer failed/)
  assert.deepEqual([total(t), books(t).find(ref)], [0, null])
})

test('closed months: no register nor void, but the seal still arrives', async () => {
  const { t, supplier } = await setup()
  const dte = dteOf(1)
  books(t).register({ ...request('v-1', sale('1', supplier, { documentClass: '4', dte: { ...dte, seal: null } })), sourceModule: 'ventas' })
  await ok(post(t, '/periods/2026-11/close'))
  const own = { sourceModule: 'ventas', sourceRef: 'v-1' } as const
  assert.equal(codeOf(() => books(t).register(request('doc-1', purchase('1', supplier)))), 'period_closed')
  assert.equal(codeOf(() => books(t).void({ ...own, book: 'ventas_contribuyente' }, 'x')), 'period_closed')
  books(t).updateDte(own, dte)
  const id = books(t).find({ ...own, book: 'ventas_contribuyente' })!.taxEntryId
  assert.equal((await ok(get(t, `/entries/${id}`))).seal, 'SELLO1')
})
