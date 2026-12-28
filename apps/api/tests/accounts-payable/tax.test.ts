import assert from 'node:assert/strict'
import { test } from 'node:test'
import { create, note, ok, post, send, purchase, setup, type Fix } from './helpers.js'

const book = async (f: Fix) =>
  (f.t.sqlite.prepare("select number, status, taxable, vat, total, period from tax_entries where source_module = 'cxp' order by number, status").all() as Record<string, string>[])
const close = (f: Fix, period: string) => ok(f.t.request(`/api/tax/periods/${period}/close`, { method: 'POST', body: {} }), 'close')

// Purchases reach the IVA book by themselves (contratos.md §5), with the real module on.
test('una compra entra al libro de compras, sigue sus cambios y sale al anularla', async () => {
  const f = await setup(['tax'])
  const doc = await create(f, { number: '501' })
  assert.deepEqual((await book(f)).map((x) => [x['number'], x['total'], x['period']]), [['501', '113.00', '2026-10']])
  await ok(send(f.t, 'PUT', `/documents/${doc.id}`, purchase(f, { number: '501', taxable: '200.00', vat: '26.00' })), 'update')
  assert.deepEqual((await book(f)).map((x) => x['total']), ['226.00'])
  await ok(post(f.t, '/documents', note(f, f.docTypes.nc, doc.id, '10.00', { number: '9' })), 'note', 201)
  assert.equal((await book(f)).length, 2)
  const other = await create(f, { number: '502' })
  await ok(post(f.t, `/documents/${other.id}/void`, { reason: 'Se repitió' }), 'void')
  assert.notEqual((await book(f)).find((x) => x['number'] === '502')?.['status'], (await book(f)).find((x) => x['number'] === '501')?.['status'])
})

test('con el mes de IVA cerrado la compra no se graba a medias', async () => {
  const f = await setup(['tax'])
  await create(f, { number: '601' })
  await close(f, '2026-10')
  const res = await post(f.t, '/documents', purchase(f, { number: '602' }))
  assert.equal(res.json.code, 'period_closed')
  assert.equal((f.t.sqlite.prepare("select count(*) as n from ap_documents where number = '602'").get() as { n: number }).n, 0)
  // Declared in the next month, it goes in.
  await ok(post(f.t, '/documents', purchase(f, { number: '602', taxPeriod: '2026-11' })), 'late', 201)
  assert.equal((await book(f)).find((x) => x['number'] === '602')?.['period'], '2026-11')
})
