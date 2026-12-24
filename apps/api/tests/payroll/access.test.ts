import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addEmpresa } from '../general-ledger/fixtures.js'
import { addUser, employee, get, ok, paid, post, put, setup } from './helpers.js'

test('every payroll route declares a permission', async () => {
  const t = await setup()
  addUser(t, 'nobody')
  const routes = t.app.routes.filter((r) => r.path.startsWith('/api/payroll/') && r.method !== 'ALL')
  assert.ok(routes.length > 45)
  const open: string[] = []
  for (const r of routes) {
    const res = await t.request(r.path.replace(/:\w+/g, 'x'), {
      method: r.method, role: 'sin_rol', userId: 'nobody', body: r.method === 'GET' ? undefined : {},
    })
    if (res.status !== 403 || res.json?.code === 'empresa_forbidden') open.push(`${r.method} ${r.path} → ${res.status}`)
  }
  assert.deepEqual(open, [])
})

test('without the salary permission no amount leaves the API', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '1234.56', { bankAccount: '0011223344', hireDate: '2020-01-15' })
  const run = await paid(t, '2026-08', 1)
  addUser(t, 'cap')
  const who = { role: 'digitador', userId: 'cap' }
  for (const path of ['/employees', `/employees/${e}`, '/runs', `/runs/${run.id}`, '/recurring']) {
    const res = await get(t, path, who)
    assert.equal(res.status, 200, path)
    assert.doesNotMatch(JSON.stringify(res.json), /1234\.56|617\.28|0011223344/, path)
  }
  const line = (await get(t, `/runs/${run.id}`, who)).json.lines[0]
  assert.deepEqual([line.salary, line.gross, line.net, line.isssBase, line.items[0].amount], [null, null, null, null, null])
  for (const path of [`/employees/${e}/salaries`, `/employees/${e}/prior-income`, '/reports/legal?from=2026-08&to=2026-08']) {
    assert.equal((await get(t, path, who)).status, 403, path)
  }
  // Saving the form of someone who cannot see the account does not erase it.
  const form = (await get(t, `/employees/${e}`, who)).json
  await ok(put(t, `/employees/${e}`, { ...form, phone: '2222-0000' }, who), 'save', 200)
  assert.equal((await get(t, `/employees/${e}`)).json.bankAccount, '0011223344')
  const audit = t.sqlite.prepare("select * from core_audit_log where module = 'payroll'").all()
  assert.ok(audit.length > 3)
  assert.doesNotMatch(JSON.stringify(audit), /1234\.56|617\.28|0011223344/)
})

test('an empresa never sees the employees or payrolls of another', async () => {
  const t = await setup()
  const e = await employee(t, 'E1', '600.00')
  const run = await paid(t, '2026-08', 1)
  addEmpresa(t, 'otra', 'OTR')
  const other = { empresaId: 'otra' }
  await ok(t.request('/api/empresa-modules/otra/payroll', { method: 'PUT', body: { enabled: true }, ...other }), 'activate', 200)
  assert.deepEqual((await get(t, '/employees', other)).json, [])
  assert.deepEqual((await get(t, '/runs', other)).json, [])
  for (const path of [`/employees/${e}`, `/runs/${run.id}`, `/employees/${e}/salaries`]) assert.equal((await get(t, path, other)).status, 404, path)
  assert.equal((await post(t, `/runs/${run.id}/reopen`, { reason: 'Desde otra empresa' }, other)).status, 404)
})
