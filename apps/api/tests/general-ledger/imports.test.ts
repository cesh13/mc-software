import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chartRowsOf, entryRowsOf, parseCsv, parseImportDate, parseImportMoney } from '@accounting/shared'
import { account, addUser, auditActions, costCenter, entryType, get, newApp, post, standardChart, type App } from './fixtures.js'

const chart = (t: App, text: string, o: object = {}, req = {}) =>
  t.request('/api/chart-of-accounts/accounts/import', { method: 'POST', body: { rows: chartRowsOf(text), dryRun: false, ...o }, ...req })
const entries = (t: App, text: string, o: object = {}, req = {}) => post(t, '/entries/import', { rows: entryRowsOf(text), dryRun: false, ...o }, req)
const count = (t: App, table: string) => (t.sqlite.prepare(`select count(*) n from ${table}`).get() as { n: number }).n
const messages = (r: { json: { problems: { row: number; message: string }[] } }) => r.json.problems.map((p) => `${p.row}: ${p.message}`)

test('csv: delimiters, quotes, line numbers, amounts and dates', () => {
  assert.deepEqual(parseCsv('\uFEFFa;"b;""c"""\r\n\r\n"x\ny";z\r\nlast;1'), [
    { line: 1, cells: ['a', 'b;"c"'] }, { line: 3, cells: ['x\ny', 'z'] }, { line: 5, cells: ['last', '1'] },
  ])
  assert.deepEqual(parseCsv('a\tb,c')[0]!.cells, ['a', 'b,c'])
  assert.deepEqual(['1,234.50', '$1234.5', '12,5', '1,234', '', '10.500', '-3', '10.005', 'abc', '1.2.3'].map(parseImportMoney),
    ['1234.50', '1234.50', '12.50', '1234.00', '0.00', '10.50', '-3.00', null, null, null])
  assert.deepEqual(['5/3/2026', '2026-03-05', '20260305', '05-03-26'].map(parseImportDate), ['2026-03-05', '2026-03-05', '2026-03-05', null])
})

test('chart: legacy columns, any order, review saves nothing', async () => {
  const t = await newApp()
  const file = 'Cuenta;Nombre;Tipo;Padre;Es detalle;Nivel;C. costo\n1101;Caja;1;11;S;3;N\n1;ACTIVO;1;0;N;1;N\n11;Circulante;1;1;N;2;N\n41;Gastos;Gastos;;N;1;\n4101;Sueldos;;41;S;;S'
  const review = await chart(t, file, { dryRun: true })
  assert.deepEqual([review.status, review.json.created, review.json.problems, count(t, 'coa_accounts')], [200, 5, [], 0])
  assert.equal((await chart(t, file)).json.created, 5)
  const rows = t.sqlite.prepare('select code, level, type, is_detail d, requires_cost_center c from coa_accounts order by code').all()
  assert.deepEqual(rows.map((r) => Object.values(r as object).join('|')), ['1|1|activo|0|0', '11|2|activo|0|0', '1101|3|activo|1|0', '41|1|gastos|0|0', '4101|2|gastos|1|1'])

  // Existing accounts: rejected, skipped or renamed.
  const again = '1;ACTIVOS;1;0;N\n1102;Bancos;1;11;S'
  assert.deepEqual(messages(await chart(t, again)), ['1: La cuenta 1 ya existe.'])
  assert.equal(count(t, 'coa_accounts'), 5)
  const renamed = (await chart(t, again, { onExisting: 'renombrar' })).json
  assert.deepEqual([renamed.created, renamed.updated], [1, 1])
  assert.equal((await chart(t, again, { onExisting: 'omitir' })).json.skipped, 2)
  const list = (await t.request('/api/chart-of-accounts/integrity')).json
  assert.equal(JSON.stringify(list).includes('"error"'), false)
})

test('chart: rejects bad rows with their line, and infers parents by code', async () => {
  const t = await newApp()
  const bad = await chart(t, 'cuenta;nombre;tipo;padre;detalle\n1;Activo;1;;N\n2;Pasivo;9;;N\n11;Caja;2;1;S\n12;X;1;99;S\n111;Hija;1;11;S\n8;A;1;9;N\n9;B;1;8;N\n1;Otra;1;;N')
  assert.deepEqual(messages(bad), [
    '3: Tipo de cuenta inválido: 9. Use 1 a 7 o el nombre.',
    '3: La cuenta 2 no tiene tipo.',
    '4: La cuenta 11 es de tipo Pasivo y su padre 1 es Activo.',
    '5: La cuenta padre 99 de 12 no existe ni viene en el archivo.',
    '6: La cuenta padre 11 de 111 es de detalle.',
    '6: La cuenta 111 es de tipo Activo y su padre 11 es Pasivo.',
    '7: La cuenta 8 y su padre 9 se señalan entre sí.',
    '8: La cuenta 9 y su padre 8 se señalan entre sí.',
    '9: La cuenta 1 está repetida en el archivo.',
  ])
  assert.equal(count(t, 'coa_accounts'), 0)
  assert.equal((await chart(t, '1,Activo,1\n1101,Caja\n11,Circulante', { inferParent: true })).status, 200)
  const rows = t.sqlite.prepare('select code, level, is_detail d from coa_accounts order by code').all()
  assert.deepEqual(rows.map((r) => Object.values(r as object).join('|')), ['1|1|0', '11|2|0', '1101|3|1'])
})

async function ledger() {
  const t = await newApp()
  standardChart(t)
  account(t, { code: '4103', type: 'gastos', parent: '41', cc: true })
  await entryType(t, 'PD')
  await costCenter(t, 'ADM')
  return t
}

test('entries: groups, numbers and exact amounts', async () => {
  const t = await ledger()
  const file = [
    'tipo;fecha;numero;cuenta;detalle;cargo;abono;centro;concepto;mes',
    'PD;05/03/2026;7;4103;Papel;1,234.50;;ADM;Compra;202603',
    'PD;05/03/2026;7;1101;;;1234.50;;Compra;3',
    'pd;20260306;;4101;;10;;;Luz',
    'pd;20260306;;1101;;;10;;Luz',
    'pd;2026-03-06;;4101;;5;;;Agua',
    'pd;2026-03-06;;1101;;;5;;Agua',
  ].join('\n')
  const review = (await entries(t, file, { dryRun: true })).json
  assert.deepEqual([review.created, review.problems, count(t, 'gl_journal_entries')], [3, [], 0])
  const done = (await entries(t, file)).json
  assert.deepEqual(done.entries, review.entries)
  assert.deepEqual(done.entries.map((e: { number: string; debit: string }) => [e.number, e.debit]), [['000007', '1234.50'], ['000008', '10.00'], ['000009', '5.00']])
  const tb = (await get(t, '/reports/trial-balance?period=2026-03')).json
  assert.equal(tb.rows.find((r: { code: string }) => r.code === '1101').balance, '-1249.50')
  const saved = t.sqlite.prepare("select id, source, status from gl_journal_entries where number = '000007'").get() as { id: string; source: string; status: string }
  assert.deepEqual([saved.source, saved.status, auditActions(t, saved.id)], ['manual', 'aplicada', ['crear']])
  // The same file twice: the given number is taken, so nothing is saved.
  assert.deepEqual(messages(await entries(t, file)), ['2: La partida PD-7 ya existe en ese mes.'])
  assert.equal(count(t, 'gl_journal_entries'), 3)
})

test('entries: problems carry the row of the file; unbalanced may become drafts', async () => {
  const t = await ledger()
  const bad = await entries(t, [
    'XX;05/03/2026;1;1101;;1;', 'PD;31/02/2026;1;1101;;1;', 'PD;05/03/2026;2;9999;;1.005;;ZZZ;;04',
    'PD;05/03/2026;3;4101;a;1;', 'PD;05/03/2026;3;4103;a;;1', 'PD;05/03/2026;4;11;a;1;',
  ].join('\n'))
  assert.deepEqual(messages(bad), [
    '1: El tipo de partida XX no existe o está inactivo.', '2: Fecha inválida: 31/02/2026. Use dd/mm/aaaa.',
    '3: El mes 04 no corresponde a la fecha 05/03/2026.', '3: La cuenta 9999 no existe.',
    '3: El centro de costo ZZZ no existe o está inactivo.', '3: Cargo inválido: 1.005.',
    '5: La cuenta 4103 exige centro de costo.', '6: Cuenta 11 no es de detalle.',
  ])
  const loose = 'PD;05/03/2026;5;4101;a;3;\nPD;05/03/2026;5;1101;a;;2'
  assert.deepEqual(messages(await entries(t, loose)), ['1: La partida PD-5 no cuadra: cargos 3.00, abonos 2.00.'])
  assert.equal((await entries(t, loose, { unbalanced: 'borrador' })).json.entries[0].draft, true)

  t.sqlite.prepare("update gl_journal_entries set is_active = 0").run()
  assert.equal((await post(t, '/periods/2026-03/close')).status, 200)
  const closed = await entries(t, 'PD;05/03/2026;8;4101;a;1;\nPD;05/03/2026;8;1101;a;;1')
  assert.equal(closed.json.problems.length, 1)
  assert.match(closed.json.problems[0].message, /cerrado/i)
})

test('imports need their own permission', async () => {
  const t = await ledger()
  addUser(t, 'viewer')
  const who = { role: 'viewer', userId: 'viewer' }
  assert.equal((await chart(t, '1;A;1', {}, who)).status, 403)
  assert.equal((await entries(t, 'PD;05/03/2026;;1101;a;1;', {}, who)).status, 403)
})
