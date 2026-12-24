import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { importContac, importFixedAssets, importParties, type SqlHandle } from '@accounting/legacy-import'
import { createTestApp } from '../../src/testing/test-app.js'
import { DEPRECIATION_LEDGER, writeAfijo } from './fixed-assets-fixture.js'
import { writeContac } from './fixture.js'
import { writeMcerp } from './parties-fixture.js'

async function setup() {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties', 'fixed-assets'] })
  const root = mkdtempSync(path.join(tmpdir(), 'afijo-'))
  writeContac(path.join(root, 'CONTAC'), undefined, DEPRECIATION_LEDGER)
  writeMcerp(root)
  writeAfijo(root)
  const db = t.sqlite as unknown as SqlHandle
  const contac = importContac(db, { sourceDir: path.join(root, 'CONTAC') })
  importParties(db, { sourceRoot: root, siglas: 'TS' })
  const empresaId = contac.empresa.id
  t.sqlite.prepare("INSERT INTO core_empresa_modules VALUES (?, 'fixed-assets', 1, 'x', 'x')").run(empresaId)
  const run = (replace = false) => importFixedAssets(db, { sourceRoot: root, siglas: 'TS', replace })
  const get = async (url: string) => {
    const r = await t.request(`/api/fixed-assets${url}`, { empresaId })
    assert.equal(r.status, 200, JSON.stringify(r.json))
    return r.json
  }
  const sources = () => t.sqlite.prepare(
    "SELECT period, source FROM gl_journal_entries WHERE legacy_ref LIKE '%|05|%' ORDER BY period",
  ).all() as { period: string; source: string }[]
  const again = () => importContac(db, { sourceDir: path.join(root, 'CONTAC'), siglas: 'TS', replace: true })
  return { t, run, get, sources, again, empresaId, done: () => rmSync(root, { recursive: true, force: true }) }
}

test('imports catalogs, assets and runs, and reports what does not match', async () => {
  const s = await setup()
  try {
    const r = s.run()
    assert.deepEqual(r.counts, { categories: 2, locations: 1, custodians: 1, assets: 4, runs: 2, lines: 5, depreciated: '57.00' })
    const issues = Object.fromEntries(Object.entries(r.issues).filter(([, v]) => v.length))
    assert.deepEqual(issues, {
      cuenta_no_encontrada: ['888 (activo A3)'], catalogo_no_encontrado: ['CLASIFI ZZ (activo A3)'], proveedor_no_encontrado: ['NADIE'],
      sin_fecha_de_compra: ['A4'], no_depreciable_con_lineas: ['A2'], depreciado_de_mas: ['A3'],
      partida_con_lineas_manuales: ['202402|05|0000001'], libro_mas_reciente: ['2024-03'], codigo_solo_en_libro: ['A9'],
    })
    const assets = await s.get('/assets')
    const a1 = await s.get(`/assets/${assets.find((a: { code: string }) => a.code === 'A1').id}`)
    // Residual from the purchase value minus VDEPRE, never the overflowed VRESIDUAL.
    assert.deepEqual([a1.acquisitionCost, a1.salvageValue, a1.monthly, a1.accumulated, a1.bookValue], ['1000.00', '100.00', '15.00', '30.00', '970.00'])
    assert.equal(a1.notes, 'Comprado usado.\nVer garantía.')
    assert.ok(a1.supplierId)
    const a3 = assets.find((a: { code: string }) => a.code === 'A3')
    assert.equal(a3.status, 'depreciado')
  } finally {
    s.done()
  }
})

test('only an entry that is exactly the run changes owner; the others stay imported', async () => {
  const s = await setup()
  try {
    s.run()
    assert.deepEqual(s.sources().map((x) => x.source), ['activo_fijo', 'importado', 'importado'])
    const runs = await s.get('/runs')
    assert.ok(runs.every((x: { imported: boolean; canVoid: boolean; entryId: string | null }) => x.imported && !x.canVoid && x.entryId))
  } finally {
    s.done()
  }
})

test('repeating needs replace, gives the same result, and is refused after native runs', async () => {
  const s = await setup()
  try {
    const first = s.run()
    assert.throws(() => s.run(), /ya tiene activos importados/)
    const again = s.run(true)
    assert.deepEqual(again.replaced, { assets: 4, runs: 2 })
    assert.deepEqual(again.counts, first.counts)
    assert.equal(again.reattributed?.updated, 1)
    assert.deepEqual(s.sources().map((x) => x.source), ['activo_fijo', 'importado', 'importado'])
    s.t.sqlite.prepare("UPDATE fa_depreciation_runs SET legacy_key = NULL WHERE period = '2024-02'").run()
    assert.throws(() => s.run(true), /ya generó depreciaciones/)
  } finally {
    s.done()
  }
})

test('the ledger can be imported again under the imported depreciations', async () => {
  const s = await setup()
  try {
    s.run()
    const linked = () => s.t.sqlite.prepare(
      `SELECT r.period, e.legacy_ref = r.legacy_key AS same, e.source_ref = r.id AS owned FROM fa_depreciation_runs r
       JOIN gl_journal_entries e ON e.id = r.entry_id ORDER BY r.period`,
    ).all()
    const before = linked()
    assert.ok(before.length > 0)
    s.again()
    assert.deepEqual(linked(), before)
    assert.deepEqual(s.sources().map((x) => x.source), ['activo_fijo', 'importado', 'importado'])
  } finally {
    s.done()
  }
})

test('without the module installed the import says what to do', async () => {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties'] })
  assert.throws(() => importFixedAssets(t.sqlite as unknown as SqlHandle, { sourceRoot: tmpdir() }), /Active el módulo Activo fijo/)
})
