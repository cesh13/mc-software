import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STATEMENT_KINDS, STATEMENT_MODELS, statementTemplateInput, type StatementTemplateInput } from '@accounting/shared'
import { accId, addEmpresa, addUser, entry, entryType, get, newApp, post, put, standardChart, type App } from './fixtures.js'

type Line = { key: string; amounts: string[]; percents: (string | null)[]; accounts: { code: string; amounts: string[] }[] }
const line = (r: { lines: Line[] }, key: string) => r.lines.find((l) => l.key === key)!
const run = async (t: App, q: string) => {
  const r = await get(t, `/reports/statement?${q}`)
  assert.equal(r.status, 200, JSON.stringify(r.json))
  return r.json
}

function template(t: App, over: Partial<StatementTemplateInput> = {}): StatementTemplateInput {
  return {
    name: 'Comercial', kind: 'comercial', baseKey: 'ventas',
    lines: [
      { key: 'ventas', kind: 'cuentas', label: 'Ventas', accounts: [{ accountId: accId(t, '5101') }] },
      { key: 'costo', kind: 'cuentas', label: 'Costo', accounts: [{ accountId: accId(t, '4101') }] },
      { key: 'bruta', kind: 'total', label: 'Utilidad bruta', terms: [{ key: 'ventas', sign: 1 }, { key: 'costo', sign: -1 }] },
    ],
    ...over,
  }
}

async function scenario() {
  const t = await newApp()
  standardChart(t)
  const pd = await entryType(t)
  const pair = (dr: string, cr: string, n: string) => [{ a: accId(t, dr), d: n }, { a: accId(t, cr), c: n }]
  await entry(t, pd, '2025-02', pair('1101', '5101', '80.00'))
  await entry(t, pd, '2026-01', pair('1101', '5101', '200.00'))
  await entry(t, pd, '2026-01', pair('4101', '1101', '50.00'))
  await entry(t, pd, '2026-02', pair('1101', '5101', '100.00'))
  await entry(t, pd, '2026-02', pair('4102', '1101', '33.33'))
  return t
}

test('starter models are valid formats', () => {
  for (const kind of STATEMENT_KINDS) {
    assert.doesNotThrow(() => statementTemplateInput.parse({ name: kind, kind, ...STATEMENT_MODELS[kind] }))
  }
})

test('total, monthly and comparative views, with percentages', async () => {
  const t = await scenario()
  const { id } = (await post(t, '/statement-templates', template(t))).json
  const base = `templateId=${id}&from=2026-01&to=2026-02`
  const total = await run(t, base)
  assert.deepEqual(line(total, 'bruta').amounts, ['250.00'])
  assert.deepEqual(line(total, 'bruta').percents, ['83.33'])
  assert.deepEqual(line(total, 'ventas').accounts[0]!.amounts, ['300.00'])
  const monthly = await run(t, `${base}&view=mensual`)
  assert.deepEqual(monthly.columns.length, 3)
  assert.deepEqual(line(monthly, 'bruta').amounts, ['150.00', '100.00', '250.00'])
  assert.deepEqual(monthly.check, total.check)
  const cmp = await run(t, `${base}&view=comparativo&baseFrom=2025-01&baseTo=2025-02`)
  assert.deepEqual(line(cmp, 'ventas').amounts, ['300.00', '80.00'])
  assert.equal((await get(t, `/reports/statement?${base}&view=comparativo`)).status, 400)
})

test('control: result against the books and accounts counted wrong', async () => {
  const t = await scenario()
  const { id } = (await post(t, '/statement-templates', template(t))).json
  const q = `templateId=${id}&from=2026-01&to=2026-02`
  const missing = (await run(t, q)).check
  assert.deepEqual([missing.result, missing.ledgerResult, missing.difference], ['250.00', '216.67', '33.33'])
  assert.deepEqual(missing.accounts, [{ code: '4102', name: 'Cuenta 4102', amount: '33.33', issue: 'falta' }])

  // The parent brings 4101 again (repeated); half of 5101 is partial.
  const bad = template(t)
  bad.lines = [
    { key: 'ventas', kind: 'cuentas', label: 'Ventas', accounts: [{ accountId: accId(t, '5101'), percent: '50' }] },
    { key: 'costo', kind: 'cuentas', label: 'Costo', accounts: [{ accountId: accId(t, '4101') }, { accountId: accId(t, '4') }] },
    bad.lines[2]!,
  ]
  assert.equal((await put(t, `/statement-templates/${id}`, bad)).status, 200)
  const r = (await run(t, q)).check
  assert.deepEqual(r.accounts.map((a: { code: string; issue: string }) => [a.code, a.issue]), [['4101', 'repetida'], ['5101', 'parcial']])
  assert.equal(r.result, '16.67')
})

test('inventory lines read opening and closing balances', async () => {
  const t = await scenario()
  const acc = [{ accountId: accId(t, '1101') }]
  const { id } = (await post(t, '/statement-templates', template(t, {
    kind: 'industrial', baseKey: null,
    lines: [
      { key: 'ini', kind: 'cuentas', label: 'Inicial', basis: 'saldo_inicial', accounts: acc },
      { key: 'fin', kind: 'cuentas', label: 'Final', basis: 'saldo_final', accounts: acc },
      { key: 'uso', kind: 'total', label: 'Variación', terms: [{ key: 'fin', sign: 1 }, { key: 'ini', sign: -1 }] },
    ],
  }))).json
  const r = await run(t, `templateId=${id}&from=2026-02&to=2026-02`)
  assert.deepEqual(['ini', 'fin', 'uso'].map((k) => line(r, k).amounts[0]), ['230.00', '296.67', '66.67'])
})

test('formats: rules, permissions, empresa isolation and audit', async () => {
  const t = await scenario()
  const created = await post(t, '/statement-templates', template(t))
  assert.equal(created.status, 201)
  const { id } = created.json
  assert.equal((await post(t, '/statement-templates', template(t, { name: 'COMERCIAL' }))).status, 409)
  assert.equal((await post(t, '/statement-templates', template(t, { name: 'X', lines: [
    { key: 'a', kind: 'total', label: 'Total', terms: [{ key: 'b', sign: 1 }] },
    { key: 'b', kind: 'cuentas', label: 'Abajo' },
  ] }))).status, 400)

  addEmpresa(t, 'other', 'OTR')
  const other = { empresaId: 'other' }
  assert.deepEqual((await get(t, '/statement-templates', other)).json, [])
  assert.equal((await put(t, `/statement-templates/${id}`, template(t), other)).status, 404)
  assert.equal((await post(t, '/statement-templates', template(t), other)).status, 400) // accounts of another empresa

  addUser(t, 'viewer')
  assert.equal((await post(t, '/statement-templates', template(t, { name: 'Y' }), { role: 'viewer', userId: 'viewer' })).status, 403)
  assert.equal((await post(t, `/statement-templates/${id}/deactivate`)).status, 200)
  assert.deepEqual((await get(t, '/statement-templates')).json, [])
  const actions = t.sqlite.prepare("select action from core_audit_log where entity = 'statement_template' order by rowid").all()
  assert.deepEqual(actions, [{ action: 'crear' }, { action: 'desactivar' }])
})
