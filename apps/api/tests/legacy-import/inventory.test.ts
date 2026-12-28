import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { importInventory, importParties, runImporters, type SqlHandle } from '@accounting/legacy-import'
import { createTestApp } from '../../src/testing/test-app.js'
import { LATER_MOVEMENT, writeInv64 } from './inventory-fixture.js'
import { writeMcerp } from './parties-fixture.js'

async function setup(modules = ['chart-of-accounts', 'general-ledger', 'parties', 'inventory']) {
  const t = await createTestApp({ modules })
  const dir = mkdtempSync(path.join(tmpdir(), 'inv64-test-'))
  writeMcerp(dir)
  writeInv64(dir)
  const db = t.sqlite as unknown as SqlHandle
  const rows = (sql: string) => db.prepare(sql).all() as Record<string, unknown>[]
  const n = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n
  return { t, db, dir, rows, n, done: () => rmSync(dir, { recursive: true, force: true }) }
}

test('imports catalogs and the kárdex at its fixed cost, and reports the planted differences', async () => {
  const s = await setup()
  try {
    importParties(s.db, { sourceRoot: s.dir })
    const r = importInventory(s.db, { sourceRoot: s.dir, now: '2026-12-24T00:00:00.000Z' })
    assert.deepEqual([r.counts['inv_warehouses'], r.counts['inv_groups'], r.counts['inv_items']], [2, 2, 4])
    // II 1 · CO F-1 · SV 00001 twice (C and F) · transfer T1 · SV 00003 · lone T2 · XX 7
    assert.equal(r.counts['inv_documents'], 8)
    assert.equal(r.counts['inv_movements'], 10)
    const types = s.rows('SELECT code, direction, kind FROM inv_movement_types ORDER BY code')
    assert.deepEqual(types.map((x) => `${x['code']}:${x['direction']}:${x['kind']}`), [
      'CO:in:compra', 'EC:in:compra', 'II:in:inicial', 'MM:out:otro', 'SA:out:ajuste', 'SAE:in:ajuste', 'SV:out:venta', 'TR:transfer:transferencia', 'XX:in:otro',
    ])
    assert.deepEqual(r.repeatedConcepts.map((c) => c.concept), ['EC'])
    const numbers = s.rows("SELECT d.number FROM inv_documents d JOIN inv_movement_types t ON t.id = d.type_id WHERE t.code = 'SV' ORDER BY d.number")
    assert.deepEqual(numbers.map((x) => x['number']), ['00001', '00001/2', '00003'])
    // The undated sale took its header's date; the purchase found its supplier.
    assert.equal(s.rows("SELECT date FROM inv_documents WHERE number = '00003'")[0]!['date'], '2026-02-15')
    assert.ok(s.rows("SELECT party_id FROM inv_documents WHERE number = 'F-1'")[0]!['party_id'])
    assert.deepEqual(Object.keys(r.warnings).sort(), [
      'cantidad_cero', 'concepto_en_otra_direccion', 'concepto_no_encontrado', 'cuenta_no_encontrada', 'numero_repetido', 'producto_no_encontrado',
      'producto_sin_cuenta', 'producto_sin_grupo', 'sin_fecha', 'transferencia_sin_pareja',
    ])
    assert.equal(s.n('gl_journal_entries'), 0)

    // A1: 10 + 10 - 5 - 1 + 2 in two warehouses = 16 at 40.00; the transfer moves no value.
    const state = s.rows("SELECT c.* FROM inv_cost_state c JOIN inv_items i ON i.id = c.item_id WHERE i.code = 'A1'")[0]!
    assert.deepEqual([state['quantity'], state['value'], state['average_cost'], state['last_cost']], ['16.00000', '40.00', '2.50000', '3.00000'])
    const { parity } = r
    assert.deepEqual(parity.quantityDifferences.map((d) => [d.item, d.legacyQty, d.computedQty, d.warehouses]), [
      ['B1', '5.00000', '4.00000', ['1: 5.00000 / 4.00000']],
    ])
    assert.deepEqual(parity.costDifferences.map((d) => [d.item, d.legacyCost, d.computedCost]), [['A1', '2.33333', '2.50000'], ['B1', '9.00000', '4.00000']])
    assert.deepEqual(parity.balances.map((b) => [b.table, b.rowsCompared, b.quantityMismatches, b.valueMismatches, b.latestMismatches]), [
      ['MESES', 4, 1, 1, 1], ['BODMES', 1, 0, 0, 0], ['SALDOLO', 2, 0, null, 0],
    ])
  } finally {
    s.done()
  }
})

test('a second run adds only what is new; replace repeats the load', async () => {
  const s = await setup()
  try {
    importInventory(s.db, { sourceRoot: s.dir })
    const again = importInventory(s.db, { sourceRoot: s.dir })
    assert.equal(again.counts['documentos_ya_importados'], 8)
    assert.equal(again.counts['inv_documents'], undefined)
    assert.deepEqual([s.n('inv_items'), s.n('inv_documents'), s.n('inv_movements')], [4, 8, 10])
    writeInv64(s.dir, [LATER_MOVEMENT])
    const later = importInventory(s.db, { sourceRoot: s.dir })
    assert.deepEqual([later.counts['inv_documents'], s.n('inv_documents')], [1, 9])
    const replaced = importInventory(s.db, { sourceRoot: s.dir, replace: true })
    assert.deepEqual(replaced.replaced, { documents: 9, movements: 11 })
    assert.deepEqual([s.n('inv_items'), s.n('inv_documents'), s.n('inv_movements'), s.n('inv_movement_types')], [4, 9, 11, 9])
  } finally {
    s.done()
  }
})

test('the platform works on top of the imported history', async () => {
  const s = await setup()
  try {
    importInventory(s.db, { sourceRoot: s.dir })
    await s.t.request('/api/empresa-modules/empresa-test/inventory', { method: 'PUT', body: { enabled: true } })
    await s.t.request('/api/empresa-settings', { method: 'PUT', body: { namespace: 'inventory', key: 'postToGl', value: false } })
    const id = (table: string, code: string) => String(s.rows(`SELECT id FROM ${table} WHERE code = '${code}'`)[0]!['id'])
    const base = { typeId: id('inv_movement_types', 'SV'), warehouseId: id('inv_warehouses', '1'), lines: [{ itemId: id('inv_items', 'A1'), quantity: '1' }] }
    const legacy = s.rows("SELECT id FROM inv_documents WHERE number = '00003'")[0]!['id']
    // Closed in the legacy, closed here.
    assert.equal((await s.t.request('/api/inventory/documents', { body: { ...base, date: '2026-01-20' } })).status, 409)
    // The series starts at 000001 and skips a number the history already used.
    s.db.prepare("UPDATE inv_documents SET number = '000001' WHERE id = ?").run(legacy)
    const sale = await s.t.request('/api/inventory/documents', { body: { ...base, date: '2026-03-01' } })
    assert.equal(sale.status, 201, JSON.stringify(sale.json))
    const doc = await s.t.request(`/api/inventory/documents/${sale.json.id}`)
    assert.deepEqual([doc.json.number, doc.json.lines[0].unitCost, doc.json.imported], ['000002', '2.50000', false])
    const old = await s.t.request(`/api/inventory/documents/${legacy}`)
    assert.equal(old.json.imported, true)
    const voided = await s.t.request(`/api/inventory/documents/${legacy}/void`, { body: { reason: 'prueba' } })
    assert.deepEqual([voided.status, voided.json.code], [409, 'document_imported'])
  } finally {
    s.done()
  }
})

test('from the migration screen: refuses over an opening stock captured here, and without the module', async () => {
  const s = await setup()
  const bare = await setup(['chart-of-accounts', 'general-ledger', 'parties'])
  try {
    assert.match(runImporters(bare.db, ['inventory'], { root: bare.dir })[0]!.error ?? '', /Active el módulo Inventario/)
    const ok = runImporters(s.db, ['parties', 'inventory'], { root: s.dir })
    assert.deepEqual(ok.map((r) => [r.importer, r.ok]), [['parties', true], ['inventory', true]])
    const keys = ok[1]!.findings.map((f) => f.key)
    for (const k of ['concepto_repetido', 'existencia_distinta', 'costo_distinto', 'saldos_meses']) assert.ok(keys.includes(`inventory:${k}`), k)
    s.db.prepare("UPDATE inv_documents SET legacy_key = NULL WHERE number = '1'").run()
    const refused = runImporters(s.db, ['inventory'], { root: s.dir })[0]!
    assert.deepEqual([refused.ok, refused.findings[0]!.severity], [false, 'bloquea'])
  } finally {
    s.done()
    bare.done()
  }
})
