import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addEmpresa, addUser } from '../parties/helpers.js'
import { ok, setup } from './helpers.js'

const ROUTES: Record<string, string[]> = {
  '/api/sales': [
    'GET /documents', 'GET /documents/x', 'POST /documents', 'POST /documents/preview', 'POST /documents/credit-notes', 'POST /documents/debit-notes',
    'POST /documents/x/void', 'POST /documents/x/correct', 'GET /periods', 'POST /periods/2026-01/close', 'POST /periods/2026-01/reopen', 'GET /reports/sales',
    'GET /series', 'POST /series', 'PATCH /series/x', 'POST /series/x/deactivate', 'POST /series/x/reactivate', 'GET /items', 'PUT /items/x', 'GET /price',
    'GET /price-lists', 'POST /price-lists', 'PATCH /price-lists/x', 'POST /price-lists/x/deactivate', 'POST /price-lists/x/reactivate',
    'GET /price-lists/x/prices', 'PUT /price-lists/x/prices',
  ],
  '/api/accounts-receivable': [
    'GET /documents', 'POST /documents', 'POST /documents/x/void', 'GET /documents/x/applications', 'POST /documents/apply',
    'POST /documents/applications/x/release', 'GET /receipts', 'GET /receipts/x', 'POST /receipts', 'POST /receipts/x/void', 'POST /receipts/x/reject',
    'GET /deposits', 'POST /deposits', 'POST /deposits/x/void', 'GET /reports/statement', 'GET /reports/aging', 'GET /reports/due', 'GET /reports/large-cash',
    'GET /customers/x/terms', 'PUT /customers/x/terms', 'GET /salespeople', 'POST /salespeople', 'PATCH /salespeople/x', 'POST /salespeople/x/deactivate',
    'POST /salespeople/x/reactivate', 'GET /periods', 'POST /periods/2026-01/close', 'POST /periods/2026-01/reopen',
  ],
  '/api/dte': [
    'GET /documents', 'GET /documents/gaps', 'GET /documents/x', 'POST /documents/x/send', 'POST /documents/x/reconcile', 'POST /documents/x/retry-invalidation',
    'GET /status', 'PUT /credentials', 'GET /establishments', 'POST /establishments', 'PATCH /establishments/x', 'POST /establishments/x/deactivate',
    'POST /establishments/x/reactivate', 'GET /establishments/x/numbers', 'PUT /establishments/x/numbers', 'GET /contingencies',
    'POST /establishments/x/contingency', 'POST /establishments/x/contingency/leave', 'POST /contingencies/x/retry',
  ],
}

test('every route of the three modules needs a permission', async () => {
  const { t } = await setup()
  addUser(t, 'u-nadie')
  for (const [base, routes] of Object.entries(ROUTES)) {
    for (const route of routes) {
      const [method, path] = route.split(' ') as [string, string]
      const r = await t.request(base + path, { method, role: 'sin-rol', userId: 'u-nadie', body: method === 'GET' ? undefined : {} })
      assert.equal(r.status, 403, `${method} ${base}${path} -> ${r.status}`)
    }
  }
})

test('a digitador sells but does not void nor see costs', async () => {
  const w = await setup()
  addUser(w.t, 'u-dig')
  const who = { role: 'digitador', userId: 'u-dig' }
  const r = await w.sell(w.sale(), who)
  assert.equal(r.status, 201, JSON.stringify(r.json))
  assert.equal(r.json.totalCost, undefined)
  assert.equal(r.json.lines[0].unitCost, undefined)
  assert.equal((await w.t.request(`/api/sales/documents/${r.json.id}/void`, { body: { reason: 'Error de cliente' }, ...who })).status, 403)
})

test('another empresa does not see nor use these documents', async () => {
  const w = await setup()
  const doc = await w.sold(w.sale())
  addEmpresa(w.t, 'empresa-otra', 'OTR')
  for (const id of ['chart-of-accounts', 'general-ledger', 'parties', 'inventory', 'accounts-receivable', 'dte', 'sales']) {
    await w.t.request(`/api/empresa-modules/empresa-otra/${id}`, { method: 'PUT', body: { enabled: true } })
  }
  const as = { empresaId: 'empresa-otra' }
  assert.equal((await w.t.request(`/api/sales/documents/${doc.id}`, as)).status, 404)
  assert.deepEqual((await w.t.request('/api/sales/documents', as)).json, [])
  assert.deepEqual((await w.t.request('/api/dte/documents', as)).json, [])
  assert.deepEqual((await w.t.request('/api/accounts-receivable/documents?all=1', as)).json, [])
  assert.equal((await ok(w.t, '/api/sales/documents')).length, 1)
})
