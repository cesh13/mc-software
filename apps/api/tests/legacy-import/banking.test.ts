import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { importBanking, importContac, importParties, runImporters, type SqlHandle } from '@accounting/legacy-import'
import { createTestApp } from '../../src/testing/test-app.js'
import * as ap from '../accounts-payable/helpers.js'
import { activate, get, ok, post } from '../banking/helpers.js'
import { SUMMED_MOVEMENT, writeBanking } from './banking-fixture.js'

const NOW = '2026-12-24T00:00:00.000Z'

async function setup(modules = ['chart-of-accounts', 'general-ledger', 'parties', 'banking', 'accounts-payable']) {
  const t = await createTestApp({ modules })
  const dir = mkdtempSync(path.join(tmpdir(), 'banking-test-'))
  writeBanking(dir)
  const db = t.sqlite as unknown as SqlHandle
  const rows = (sql: string) => db.prepare(sql).all() as Record<string, unknown>[]
  // The company of the test session is the one in the legacy folder.
  db.prepare("UPDATE core_empresas SET siglas = 'TS' WHERE id = ?").run(t.empresaId)
  importContac(db, { sourceDir: path.join(dir, 'CONTAC'), siglas: 'TS' })
  importParties(db, { sourceRoot: dir, siglas: 'TS' })
  const run = (replace = false) => importBanking(db, { sourceRoot: dir, siglas: 'TS', replace, now: NOW })
  return { t, db, dir, rows, run, done: () => rmSync(dir, { recursive: true, force: true }) }
}

test('bank movements take their direction from the ledger and own only the entries that are theirs alone', async () => {
  const s = await setup()
  try {
    const r = s.run()
    const docs = s.rows(`SELECT d.number, d.direction, d.kind, d.amount, d.status, d.voided_at, d.owns_entry, d.gl_line_id IS NOT NULL AS line, e.source
      FROM bnk_documents d LEFT JOIN gl_journal_entries e ON e.id = d.gl_entry_id ORDER BY d.date, d.number`)
    assert.deepEqual(docs.map((d) => [d['number'], d['direction'], d['kind'], d['amount'], d['status'], d['owns_entry'], d['line'], d['source']]), [
      ['0000101', 'out', 'check', '113.00', 'issued', 1, 1, 'bancos'],
      ['77', 'in', 'deposit', '500.00', 'issued', 1, 1, 'bancos'],
      ['12', 'out', 'transfer', '80.00', 'issued', 1, 1, 'bancos'],
      ['0000102', 'out', 'check', '10.00', 'issued', 0, 1, 'importado'],
      ['0000103', 'out', 'check', '15.00', 'issued', 0, 1, 'importado'],
      ['78', 'in', 'deposit', '45.00', 'issued', 0, 0, 'importado'],
      ['0000104', 'out', 'check', '0.00', 'voided', 0, 0, null],
      ['103/2', 'out', 'check', '6.00', 'issued', 0, 0, null],
    ])
    // What the person captured: the supplier paid by the cheque is not a line of theirs.
    const lines = s.rows('SELECT d.number, a.code, l.debit, l.credit FROM bnk_document_lines l JOIN bnk_documents d ON d.id = l.document_id JOIN coa_accounts a ON a.id = l.account_id ORDER BY d.number, l.line_no')
    assert.deepEqual(lines.map((l) => Object.values(l)), [['77', '31', '0.00', '500.00'], ['77', '111', '30.00', '0.00'], ['77', '31', '0.00', '30.00']])
    const [account] = s.rows('SELECT number, next_check_number FROM bnk_accounts')
    assert.deepEqual(account, { number: '001-1', next_check_number: '0000105' })
    assert.deepEqual(['cuenta_banco_sin_contable', 'monto_distinto', 'numero_repetido', 'partida_compartida', 'partida_no_encontrada', 'tipo_contradictorio']
      .map((k) => r.warnings[k]?.count), [1, 1, 1, 2, 1, 1])
    // The opening is not in the ledger; 30 + 5 have no movement; -5 of another amount and +6 of a cheque without entry.
    assert.deepEqual(r.parity.accounts, [{
      account: '001-1', glAccount: '111', documents: '1321.00', ledger: '357.00', difference: '-964.00', openingDifference: '-1000.00',
      unlinkedLines: 2, unlinkedNet: '35.00', amountDifferences: '1.00', shared: false,
    }])
  } finally {
    s.done()
  }
})

test('a movement that adds up several bank lines of its entry has no other amount', async () => {
  const s = await setup()
  try {
    writeBanking(s.dir, [SUMMED_MOVEMENT])
    const r = s.run()
    assert.deepEqual(r.warnings['monto_distinto']?.messages, ['202401 001-1 2 78: 45.00 / 40.00'])
  } finally {
    s.done()
  }
})

test('supplier documents, notes, quedans, provisions and payments keep the legacy balances', async () => {
  const s = await setup()
  try {
    const r = s.run()
    assert.deepEqual([r.counts['ap_documents'], r.counts['notas_proveedor'], r.counts['ap_quedans'], r.counts['ap_provisions'], r.counts['ap_payments'], r.counts['abonos_manuales']], [4, 2, 1, 2, 2, 2])
    assert.equal(r.parity.documentsCompared, 4)
    // The payment of 20 whose cheque is missing is kept: 200 - 80 - 20 - 15 = 85, not 90.
    assert.deepEqual(r.parity.documents, [{ document: 'P02 CCF B-1', legacy: '90.00', computed: '85.00' }])
    assert.deepEqual(s.rows("SELECT number, pay_on FROM ap_quedans"), [{ number: '000007', pay_on: '2024-02-16' }])
    assert.equal(s.rows("SELECT next_value FROM core_sequences WHERE scope = 'ap_quedan'")[0]!['next_value'], 8)
    // The batch of A-1 and A-2 is only theirs; the one of B-1 has other lines.
    const provisions = s.rows('SELECT p.number, e.source FROM ap_provisions p JOIN gl_journal_entries e ON e.id = p.gl_entry_id ORDER BY p.number')
    assert.deepEqual(provisions, [{ number: 'DI-000001-202401', source: 'cxp' }, { number: 'DI-000002-202401', source: 'importado' }])
    const costs = s.rows('SELECT d.number, a.code, c.amount FROM ap_cost_lines c JOIN ap_documents d ON d.id = c.document_id JOIN coa_accounts a ON a.id = c.account_id ORDER BY d.number')
    assert.deepEqual(costs.map((c) => Object.values(c)), [['A-1', '41', '100.00'], ['A-2', '41', '50.00']])
    const manual = s.rows("SELECT reference, reason FROM ap_payments WHERE source = 'manual' ORDER BY reference")
    assert.deepEqual(manual, [
      { reference: '0000999', reason: 'Su cheque no se encontró en el sistema anterior' }, { reference: 'COMP', reason: 'Cancelación manual en el sistema anterior' },
    ])
    assert.deepEqual(['nota_sin_documento', 'comprobante_repetido', 'comprobante_sin_proveedor', 'abono_sin_comprobante', 'abono_sin_cheque', 'provision_sin_documento', 'costo_sin_detalle', 'provision_distinta', 'documento_en_dos_partidas']
      .map((k) => r.warnings[k]?.count ?? 0), [1, 1, 1, 1, 1, 1, 1, 1, 0])
    assert.deepEqual(r.settings, ['tipo de partida: DI', 'cuenta de proveedores: 21', 'cuenta de IVA crédito fiscal: 113'])
  } finally {
    s.done()
  }
})

test('the screens work on what was imported', async () => {
  const s = await setup()
  try {
    s.run()
    const accountId = s.rows('SELECT id FROM bnk_accounts')[0]!['id'] as string
    await activate(s.t, 'banking')
    await activate(s.t, 'accounts-payable')
    const unlinked = await ok(get(s.t, `/reports/unlinked?accountId=${accountId}&from=2024-01-01&to=2024-12-31`), 'unlinked')
    assert.deepEqual(unlinked.map((l: { detail: string }) => l.detail).sort(), ['Intereses sin documento', 'Otro depósito'])
    // Voiding the cheque from Bancos undoes its entry and gives the debt back.
    const cheque = s.rows("SELECT id FROM bnk_documents WHERE number = '0000101'")[0]!['id'] as string
    await ok(post(s.t, `/documents/${cheque}/void`, { reason: 'Prueba' }), 'void')
    const docs = await ok(ap.get(s.t, '/documents?view=open'), 'documents')
    assert.equal(docs.find((d: { number: string }) => d.number === 'A-1')?.balance, '113.00')
    // From here on, replacing the import would lose that work.
    assert.throws(() => s.run(true), /modificaron o anularon aquí/)
  } finally {
    s.done()
  }
})

test('it refuses to run twice, replaces on request and gives way to a new import of the ledger', async () => {
  const s = await setup()
  try {
    const first = s.run()
    assert.throws(() => s.run(), /ya tiene 8 movimientos bancarios y 6 comprobantes/)
    const again = s.run(true)
    assert.deepEqual(again.replaced, { bank: 8, payables: 6 })
    assert.equal(again.counts['bnk_documents'], first.counts['bnk_documents'])
    assert.deepEqual(again.parity, first.parity)

    const types = s.rows('SELECT id FROM gl_entry_types ORDER BY id')
    const report = importContac(s.db, { sourceDir: path.join(s.dir, 'CONTAC'), siglas: 'TS', replace: true })
    assert.equal(report.warnings['bancos_por_reimportar']?.count, 1)
    assert.deepEqual(s.rows('SELECT id FROM gl_entry_types ORDER BY id'), types)
    assert.equal(s.rows('SELECT id FROM bnk_documents').length, 0)
    assert.deepEqual(s.run().parity, first.parity)

    // Customers and suppliers too, with the documents that use them in place.
    const parties = () => s.rows('SELECT id, code, name, legacy_refs FROM pty_parties ORDER BY code')
    const before = parties()
    importParties(s.db, { sourceRoot: s.dir, siglas: 'TS', replace: true })
    assert.deepEqual(parties(), before)
    assert.equal(s.rows('PRAGMA foreign_key_check').length, 0)
  } finally {
    s.done()
  }
})

test('from the migration screen: runs after its dependencies and reports what to decide', async () => {
  const s = await setup()
  try {
    const results = runImporters(s.db, ['contac', 'parties', 'banking'], { root: s.dir, siglas: 'TS', replace: true, now: NOW })
    assert.ok(results.every((r) => r.ok), JSON.stringify(results.map((r) => r.error)))
    const findings = results.find((r) => r.importer === 'banking')!.findings
    assert.ok(findings.some((f) => f.key === 'banking:saldo_banco' && f.severity === 'decidir'))
    const again = runImporters(s.db, ['banking'], { root: s.dir, siglas: 'TS' })
    assert.ok(again[0]!.findings.some((f) => f.severity === 'bloquea'))
  } finally {
    s.done()
  }
})

test('runs with only one of the two modules, and says so when there is none', async () => {
  const onlyBank = await setup(['chart-of-accounts', 'general-ledger', 'parties', 'banking'])
  const none = await setup(['chart-of-accounts', 'general-ledger', 'parties'])
  try {
    assert.equal(onlyBank.run().counts['bnk_documents'], 7)
    assert.throws(() => none.run(), /Active los módulos/)
  } finally {
    onlyBank.done()
    none.done()
  }
})
