import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inflateRawSync } from 'node:zlib'
import { PDFDocument } from 'pdf-lib'
import { formatReportCell, reportFileName, type ReportDoc } from '@accounting/shared'
import { excelDate, columnName } from '../src/lib/exports/xlsx.js'
import { createTestApp } from '../src/testing/test-app.js'

const DOC: ReportDoc = {
  title: 'Balance de comprobación', subtitle: 'Enero 2026',
  sections: [{
    columns: [
      { label: 'Código', kind: 'code' }, { label: 'Cuenta' }, { label: 'Fecha', kind: 'date' },
      { label: 'Saldo', kind: 'money' }, { label: 'Existencia', kind: 'qty' },
    ],
    rows: [
      { cells: ['0101', 'Caja & bancos <ñ>', '2026-01-31', '1234567.50', '3.50000'], indent: 1 },
      { cells: ['0102', '=HYPERLINK("x")', null, '-12.00', null] },
      { cells: ['Total', null, null, '1234555.50', null], style: 'total' },
    ],
  }],
}

async function download(t: Awaited<ReturnType<typeof createTestApp>>, url: string, body?: unknown, role = 'consulta') {
  const res = await t.app.request(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-test-role': role, 'x-test-user': 'user-test', 'x-empresa-id': t.empresaId, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { res, bytes: Buffer.from(await res.arrayBuffer()) }
}

async function setup() {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger'] })
  t.sqlite.prepare("insert into user (id, name, email, created_at, updated_at) values ('user-test', 'Ana Prueba', 'a@x.com', 'x', 'x')").run()
  t.sqlite.prepare("insert into core_user_empresas values ('user-test', 'empresa-test', 'x')").run()
  return t
}

// Reads one member of a ZIP through its central directory.
function unzip(buf: Buffer, name: string): string {
  let at = buf.readUInt32LE(buf.length - 6)
  while (buf.readUInt32LE(at) === 0x02014b50) {
    const n = buf.readUInt16LE(at + 28)
    const local = buf.readUInt32LE(at + 42)
    if (buf.toString('utf8', at + 46, at + 46 + n) === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26)
      return inflateRawSync(buf.subarray(start, start + buf.readUInt32LE(at + 20))).toString('utf8')
    }
    at += 46 + n
  }
  throw new Error(`${name} not in zip`)
}

test('cells read the same as on screen', () => {
  assert.equal(formatReportCell('1234567.5', 'money'), '1,234,567.50')
  assert.equal(formatReportCell('0.00', 'money', true), '')
  assert.equal(formatReportCell('-1234.50000', 'qty'), '-1,234.5')
  assert.equal(formatReportCell('5.00000', 'cost'), '5.00')
  assert.equal(formatReportCell('2026-01-31', 'date'), '31/01/2026')
  assert.equal(formatReportCell('0101', 'code'), '0101')
  assert.equal(reportFileName({ title: 'Kárdex: A/1', subtitle: 'Del 01/01/2026 al 31/01/2026' }, 'pdf'), 'Kardex A 1 Del 2026-01-01 al 2026-01-31.pdf')
  assert.equal(excelDate('2026-01-31'), 46053)
  assert.equal(columnName(27), 'AB')
})

test('xlsx: exact amounts as numbers, codes and formulas as text', async () => {
  const t = await setup()
  const { res, bytes } = await download(t, '/api/exports/xlsx', DOC)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-disposition')!, /attachment; filename="Balance de comprobacion Enero 2026\.xlsx"/)
  const sheet = unzip(bytes, 'xl/worksheets/sheet1.xml')
  assert.ok(sheet.includes('<v>1234567.50</v>'))
  assert.ok(sheet.includes('<v>46053</v>'))
  assert.ok(sheet.includes('Caja &amp; bancos &lt;ñ&gt;'))
  assert.match(sheet, /t="inlineStr"><is><t xml:space="preserve">0101</)
  assert.ok(!sheet.includes('<f>'))
  assert.ok(sheet.includes('Empresa de Prueba') && sheet.includes('por Ana Prueba'))
})

test('pdf: letter pages, and long reports break into several', async () => {
  const t = await setup()
  const rows = Array.from({ length: 300 }, (_, i) => ({ cells: [String(i), `Cuenta número ${i} → 日`, null, '10.00', '1'] }))
  const { res, bytes } = await download(t, '/api/exports/pdf', { ...DOC, sections: [{ ...DOC.sections[0], rows }] })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'application/pdf')
  const pdf = await PDFDocument.load(bytes)
  assert.ok(pdf.getPageCount() > 4)
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 612, height: 792 })
})

test('exports are audited, validated and need access to the empresa', async () => {
  const t = await setup()
  await download(t, '/api/exports/xlsx', DOC)
  const log = t.sqlite.prepare("select detail from core_audit_log where action = 'exportar'").get() as { detail: string }
  assert.deepEqual(JSON.parse(log.detail), { title: DOC.title, subtitle: DOC.subtitle, format: 'xlsx', rows: 3 })
  assert.equal((await t.request('/api/exports/docx', { body: DOC })).status, 404)
  assert.equal((await t.request('/api/exports/pdf', { body: { title: 'x', sections: [] } })).status, 400)
  assert.equal((await t.request('/api/exports/pdf', { body: DOC, role: 'consulta', userId: 'otro' })).status, 403)
})
