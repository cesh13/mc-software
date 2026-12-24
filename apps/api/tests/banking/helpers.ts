import { createTestApp } from '../../src/testing/test-app.js'
import { account, entryType } from '../general-ledger/fixtures.js'

export type App = Awaited<ReturnType<typeof createTestApp>>
export type Opts = { role?: string; userId?: string; empresaId?: string | null }
type Res = Promise<{ status: number; json: any }>

export const BNK = '/api/banking'
export const get = (t: App, path: string, o: Opts = {}): Res => t.request(BNK + path, o)
export const send = (t: App, method: string, path: string, body: unknown = {}, o: Opts = {}): Res =>
  t.request(BNK + path, { method, body, ...o })
export const post = (t: App, path: string, body: unknown = {}, o: Opts = {}) => send(t, 'POST', path, body, o)

export async function ok(res: Res, what: string, status = 200) {
  const r = await res
  if (r.status !== status) throw new Error(`${what} -> ${r.status} ${JSON.stringify(r.json)}`)
  return r.json
}

export const activate = (t: App, module: string) =>
  ok(t.request(`/api/empresa-modules/${t.empresaId}/${module}`, { method: 'PUT', body: { enabled: true } }), `activate ${module}`)
export const setSetting = (t: App, namespace: string, key: string, value: unknown, validFrom?: string) =>
  ok(t.request('/api/empresa-settings', { method: 'PUT', body: { namespace, key, value, validFrom } }), `setting ${key}`)

export const closeMonth = (t: App, period: string, areas: string[]) => {
  for (const area of areas) {
    t.sqlite.prepare(`insert into core_periods (id, empresa_id, area, period, status, updated_at) values (?, ?, ?, ?, 'closed', '')
      on conflict do update set status = 'closed'`).run(`${area}-${period}`, t.empresaId, area, period)
  }
}

// Chart, entry types, one bank with two accounts and the usual operations.
export async function bankSetup(t: App) {
  const acc = {
    bank: account(t, { code: '110101' }), bank2: account(t, { code: '110102' }),
    expense: account(t, { code: '5101', type: 'gastos' }), income: account(t, { code: '4101', type: 'ingresos' }),
    liof: account(t, { code: '5109', type: 'gastos' }),
  }
  const et = { out: await entryType(t, 'CH'), in: await entryType(t, 'RE') }
  const bank = await ok(post(t, '/banks', { code: 'agr', name: 'Banco de prueba' }), 'bank', 201)
  const mkAccount = async (number: string, glAccountId: string, over = {}) => (await ok(post(t, '/accounts', {
    bankId: bank.id, number, name: `Cuenta ${number}`, kind: 'corriente', glAccountId,
    openingBalance: '1000.00', openingDate: '2026-09-30', nextCheckNumber: '000101', ...over,
  }), 'account', 201)).id as string
  const a = await mkAccount('001', acc.bank)
  const b = await mkAccount('002', acc.bank2, { openingBalance: '0.00' })
  const type = async (code: string, kind: string, direction: string) => (await ok(post(t, '/transaction-types', {
    code, name: `Tipo ${code}`, kind, direction, entryTypeId: direction === 'in' ? et.in : et.out,
  }), 'type', 201)).id as string
  const types = {
    check: await type('CH', 'check', 'out'), deposit: await type('RE', 'deposit', 'in'),
    debit: await type('NC', 'debit_note', 'out'), transfer: await type('TR', 'transfer', 'out'),
  }
  return { acc, et, bank: bank.id as string, a, b, types }
}

export async function setup() {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties', 'banking'] })
  await activate(t, 'banking')
  return { t, ...(await bankSetup(t)) }
}
export type Fix = Awaited<ReturnType<typeof setup>>

export const debit = (accountId: string, amount: string, over = {}) => ({ accountId, debit: amount, ...over })
export const credit = (accountId: string, amount: string, over = {}) => ({ accountId, credit: amount, ...over })

export const check = (f: Fix, amount: string, over: Record<string, unknown> = {}) => ({
  accountId: f.a, typeId: f.types.check, date: '2026-10-10', amount, payeeName: 'Juan Prueba', concept: 'Pago de prueba',
  lines: [debit(f.acc.expense, amount)], ...over,
})
export const deposit = (f: Fix, amount: string, over: Record<string, unknown> = {}) => ({
  accountId: f.a, typeId: f.types.deposit, date: '2026-10-12', amount, lines: [credit(f.acc.income, amount)], ...over,
})

export const entryLines = (t: App, entryId: string) =>
  (t.sqlite.prepare(`select a.code, l.debit, l.credit from gl_journal_lines l join coa_accounts a on a.id = l.account_id
    where l.entry_id = ? order by l.line_no`).all(entryId) as { code: string; debit: string; credit: string }[])
    .map((l) => `${l.code} ${l.debit} ${l.credit}`)

// First column of the first row.
export function value(t: App, sql: string, ...params: unknown[]): unknown {
  const row = t.sqlite.prepare(sql).get(...params) as Record<string, unknown> | undefined
  return row && Object.values(row)[0]
}
