import { test } from 'node:test'
import assert from 'node:assert/strict'
import { consumer, dteOf, get, mk, ok, post, purchase, put, sale, setup, total } from './helpers.js'

const code = async (r: Promise<{ status: number; json: any }>) => { const x = await r; return [x.status, x.json.code] }

test('a purchase takes the party data, adds up its total and can be edited', async () => {
  const { t, supplier } = await setup()
  const e = await mk(t, purchase('55', supplier, { amounts: { internalTaxable: '100.00', internalVat: '13.00', fovial: '1.50' } }))
  assert.deepEqual([e.partyName, e.partyNrc, e.total, e.period, e.sourceModule], ['Ferretería El Clavo', '222222-1', '114.50', '2026-11', 'manual'])
  const edited = await ok(put(t, `/entries/${e.id}`, purchase('56', supplier)))
  assert.deepEqual([edited.number, edited.total], ['56', '113.00'])
  assert.equal((await ok(get(t, '/entries?book=compras&period=2026-11&q=clavo'))).length, 1)
  assert.equal((await ok(get(t, '/entries?book=compras&period=2026-12'))).length, 0)
  const s = await ok(get(t, `/entries/suggest?date=2026-11-10&partyId=${supplier}`))
  assert.deepEqual([s.rates.vatRate, s.classification.costType], ['13', '5'])
})

test('a repeated document is found in any month; another supplier may share the number', async () => {
  const { t, supplier, other } = await setup()
  await mk(t, purchase('55', supplier))
  assert.deepEqual(await code(post(t, '/entries', purchase('55', supplier, { period: '2026-12' }))), [409, 'duplicate'])
  await mk(t, purchase('55', other))
  await mk(t, purchase('55', supplier, { documentTypeCode: '05' }))
  await mk(t, sale('9', supplier, { documentClass: '4', dte: dteOf(1) }))
  assert.deepEqual(await code(post(t, '/entries', sale('10', supplier, { documentClass: '4', dte: dteOf(1) }))), [409, 'duplicate'])
})

test('dates: late purchases need a permission, sales stay in their month, no future', async () => {
  const { t, supplier } = await setup()
  await mk(t, purchase('1', supplier, { documentDate: '2026-08-31', period: '2026-11' }))
  const late = purchase('2', supplier, { documentDate: '2026-07-31', period: '2026-11' })
  t.sqlite.prepare("insert into user (id, name, email, created_at, updated_at) values ('dig','dig','dig@test.local','x','x')").run()
  t.sqlite.prepare("insert into core_user_empresas (user_id, empresa_id, created_at) values ('dig', ?, 'x')").run(t.empresaId)
  assert.deepEqual(await code(post(t, '/entries', late, { role: 'digitador', userId: 'dig' })), [409, 'too_late'])
  await mk(t, late)
  assert.deepEqual(await code(post(t, '/entries', purchase('3', supplier, { period: '2026-10' }))), [400, 'date_after_period'])
  assert.deepEqual(await code(post(t, '/entries', sale('3', supplier, { period: '2026-12' }))), [400, 'period_mismatch'])
  assert.deepEqual(await code(post(t, '/entries', purchase('4', supplier, { documentDate: '2099-01-01' }))), [400, 'future_date'])
})

test('invalid contents are rejected with a clear message', async () => {
  const { t, supplier } = await setup()
  const bad = async (body: unknown) => (await post(t, '/entries', body)).status
  assert.equal(await bad(purchase('1', supplier, { documentTypeCode: '01' })), 400)
  assert.equal(await bad(purchase('1', supplier, { amounts: { taxable: '1.00' } })), 400)
  assert.equal(await bad(purchase('1', supplier, { amounts: { internalTaxable: '-1.00' } })), 400)
  assert.equal(await bad(purchase('1', supplier, { amounts: { excludedAmount: '1.00' } })), 400)
  assert.equal(await bad(purchase('1', supplier, { documentClass: '4' })), 400)
  assert.equal(await bad(purchase('1', supplier, { amounts: {} })), 400)
  assert.equal(await bad({ ...purchase('1', supplier), partyId: null }), 400)
  assert.equal(await bad(purchase('1', 'nope')), 400)
  assert.equal(total(t), 0)
})

test('voiding keeps the document; a closed month accepts nothing', async () => {
  const { t, supplier } = await setup()
  const e = await mk(t, purchase('1', supplier))
  const v = await ok(post(t, `/entries/${e.id}/void`, { kind: 'error', reason: 'repetida' }))
  assert.deepEqual([v.status, v.total], ['anulado', '113.00'])
  assert.deepEqual(await code(put(t, `/entries/${e.id}`, purchase('1', supplier))), [409, 'already_voided'])
  const again = await mk(t, purchase('1', supplier))
  await ok(post(t, '/periods/2026-11/close'))
  assert.equal((await ok(get(t, '/periods?year=2026')))[10].status, 'closed')
  for (const r of [
    post(t, '/entries', consumer('1', '5.00')), put(t, `/entries/${again.id}`, purchase('2', supplier)),
    post(t, `/entries/${again.id}/void`, { kind: 'error', reason: 'otra' }), post(t, '/entries/classify', { ids: [again.id], costClass: '2' }),
  ]) assert.equal((await r).json.code, 'period_closed')
  await ok(post(t, '/periods/2026-11/reopen', { reason: 'corregir un documento' }))
  await ok(post(t, '/entries/classify', { ids: [again.id], costClass: '2' }))
  await ok(post(t, '/periods/2026-11/close'))
  await ok(post(t, '/periods/2026-11/file', { ref: 'F07-1' }))
  assert.notEqual((await post(t, '/periods/2026-11/reopen', { reason: 'ya no se puede' })).status, 200)
})

test('changing the NRC shows the effect first and skips closed months', async () => {
  const { t, supplier, other } = await setup()
  await mk(t, purchase('1', supplier, { documentDate: '2026-10-05' }))
  await ok(post(t, '/periods/2026-10/close'))
  const open = await mk(t, purchase('2', supplier))
  const dry = await ok(post(t, '/entries/reassign', { from: '222222-1', partyId: other }))
  assert.deepEqual(dry.periods.map((p: any) => [p.period, p.status]), [['2026-10', 'cerrado'], ['2026-11', 'cambia']])
  assert.equal((await ok(get(t, `/entries/${open.id}`))).partyId, supplier)
  assert.equal((await ok(post(t, '/entries/reassign', { from: '0614-020202-102-2', partyId: other, dryRun: false }))).changed, 1)
  assert.equal((await ok(get(t, `/entries/${open.id}`))).partyNrc, '333333-2')
  assert.equal((await post(t, '/entries/reassign', { from: '999999-9', partyId: other })).status, 404)
})
