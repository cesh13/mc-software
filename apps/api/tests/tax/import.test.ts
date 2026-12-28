import { test } from 'node:test'
import assert from 'node:assert/strict'
import { get, ok, post, setup, total } from './helpers.js'

const ME = { nit: '06140101011010', nrc: '1111110', nombre: 'EMPRESA DE PRUEBA' }
const CLAVO = { nit: '06140202021022', nrc: '2222221', nombre: 'FERRETERIA EL CLAVO SA' }
const dte = (over: Record<string, unknown> = {}, id: Record<string, unknown> = {}) => ({
  identificacion: {
    tipoDte: '03', numeroControl: 'DTE-03-M001P001-000000000000123', codigoGeneracion: 'aaaaaaaa-1111-4111-8111-111111111111', fecEmi: '2026-11-03', ...id,
  },
  emisor: CLAVO, receptor: ME,
  resumen: { totalGravada: 100, totalExenta: 0, totalNoSuj: 0, ivaPerci1: 1, tributos: [{ codigo: '20', valor: 13 }, { codigo: 'D1', valor: 2 }] },
  selloRecibido: 'SELLO', ...over,
})
const files = (...documents: unknown[]) => documents.map((document, n) => ({ name: `f${n}.json`, document }))

test('a received DTE fills the purchase, linked to the supplier', async () => {
  const { t, supplier } = await setup()
  const r = await ok(post(t, '/entries/read-dte', { period: '2026-11', document: dte() }))
  assert.equal(total(t), 0)
  assert.deepEqual(r.warnings, [])
  assert.deepEqual([r.values.book, r.values.partyId, r.values.amounts.internalTaxable, r.values.amounts.internalVat, r.values.amounts.fovial, r.values.amounts.vatPerceived],
    ['compras', supplier, '100.00', '13.00', '2.00', '1.00'])
  assert.equal(r.values.dte.generationCode, 'AAAAAAAA-1111-4111-8111-111111111111')
})

test('a folder of files: good ones enter, repeated are skipped, foreign ones explained', async () => {
  const { t } = await setup()
  const issued = dte({ emisor: ME, receptor: CLAVO }, { codigoGeneracion: 'B', numeroControl: 'DTE-03-B' })
  const foreign = dte({ receptor: { ...CLAVO, nrc: '9', nit: '9' } }, { codigoGeneracion: 'C' })
  const load = (dryRun: boolean) => ok(post(t, '/entries/import-dte', { period: '2026-11', dryRun, files: files(dte(), dte(), issued, foreign, { a: 1 }) }))
  const dry = await load(true)
  assert.deepEqual([dry.accepted, dry.skipped, dry.failed, total(t)], [2, 1, 2, 0])
  await load(false)
  const again = await load(false)
  assert.deepEqual([again.accepted, again.skipped, total(t)], [0, 3, 2])
  assert.equal((await ok(get(t, '/entries?book=ventas_contribuyente&period=2026-11'))).length, 1)
})

test('rows pasted from a spreadsheet', async () => {
  const { t, supplier } = await setup()
  const rows = [
    ['03/11/2026', '03', '15', '222222-1', '', '0', '1,000.00', '130.00'],
    ['31/02/2026', '03', '16', '222222-1', '', '0', '1', '0.13'],
    ['03/11/2026', '3', '17', '555555-5', 'Proveedor nuevo', '', '$10.00', '1.30'],
  ]
  const r = await ok(post(t, '/entries/import-rows', { book: 'compras', period: '2026-11', rows }))
  assert.deepEqual(r.rows.map((x: any) => x.status), ['ok', 'error', 'ok'])
  const list = await ok(get(t, '/entries?book=compras&period=2026-11'))
  assert.deepEqual(list.map((e: any) => [e.number, e.partyId, e.total]).sort(), [['15', supplier, '1130.00'], ['17', null, '11.30']])
})
