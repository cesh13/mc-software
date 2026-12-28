import { createTestApp } from '../../src/testing/test-app.js'
import { account, costCenter, entryType } from '../general-ledger/fixtures.js'

export type App = Awaited<ReturnType<typeof createTestApp>>
export type Opts = { role?: string; userId?: string; empresaId?: string | null }

export const FA = '/api/fixed-assets'

export const get = (t: App, path: string, o: Opts = {}) => t.request(FA + path, o)
export const post = (t: App, path: string, body: unknown = {}, o: Opts = {}) => t.request(FA + path, { method: 'POST', body, ...o })
export const patch = (t: App, path: string, body: unknown, o: Opts = {}) => t.request(FA + path, { method: 'PATCH', body, ...o })

export async function ok(res: Promise<{ status: number; json: any }>, what: string, status = 201) {
  const r = await res
  if (r.status !== status) throw new Error(`${what} -> ${r.status} ${JSON.stringify(r.json)}`)
  return r.json
}

export async function setSetting(t: App, key: string, value: unknown) {
  await ok(t.request('/api/empresa-settings', { method: 'PUT', body: { namespace: 'fixed-assets', key, value } }), `setting ${key}`, 200)
}

// Platform with fixed assets active, accounts, an entry type, one category with
// accounts and a 24-month life, one location and one custodian.
export async function setup() {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties', 'fixed-assets'] })
  await ok(t.request('/api/empresa-modules/empresa-test/fixed-assets', { method: 'PUT', body: { enabled: true } }), 'activate', 200)
  const acc = {
    asset: account(t, { code: '1201' }),
    accum: account(t, { code: '1209' }),
    expense: account(t, { code: '5201', type: 'gastos', cc: true }),
    expense2: account(t, { code: '5202', type: 'gastos' }),
  }
  const center = await costCenter(t, '001')
  const entryTypeId = await entryType(t, 'DP')
  await setSetting(t, 'entryTypeId', entryTypeId)
  const category = (await ok(post(t, '/categories', {
    code: 'EQU', name: 'Equipo de oficina', assetAccountId: acc.asset, accumAccountId: acc.accum, expenseAccountId: acc.expense,
    defaultLifeMonths: 24,
  }), 'category')).id as string
  const location = (await ok(post(t, '/locations', { code: 'A1', name: 'Administración' }), 'location')).id as string
  const custodian = (await ok(post(t, '/custodians', { code: 'R1', name: 'Responsable Uno' }), 'custodian')).id as string
  return { t, acc, center, category, location, custodian, entryTypeId }
}
export type Setup = Awaited<ReturnType<typeof setup>>

export function assetBody(s: Setup, code: string, over: Record<string, unknown> = {}) {
  return {
    code, name: `Activo ${code}`, categoryId: s.category, locationId: s.location, costCenterId: s.center,
    acquisitionDate: '2026-01-20', acquisitionCost: '1000.00', ...over,
  }
}

export async function asset(s: Setup, code: string, over: Record<string, unknown> = {}) {
  return ok(post(s.t, '/assets', assetBody(s, code, over)), `asset ${code}`)
}

export async function run(s: Setup, period: string, over: Record<string, unknown> = {}) {
  return ok(post(s.t, '/runs', { period, ...over }), `run ${period}`)
}

export const entryLines = (t: App, entryId: string) =>
  t.sqlite.prepare(`select a.code, l.debit, l.credit, c.code as center from gl_journal_lines l join coa_accounts a on a.id = l.account_id
    left join gl_cost_centers c on c.id = l.cost_center_id where l.entry_id = ? order by l.line_no`).all(entryId) as
    { code: string; debit: string; credit: string; center: string | null }[]
