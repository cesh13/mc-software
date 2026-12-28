import type { PayConcept, RunDetail, RunLine } from '@accounting/shared'
import { createTestApp } from '../../src/testing/test-app.js'
import { account, addUser, costCenter, entryType } from '../general-ledger/fixtures.js'

export type App = Awaited<ReturnType<typeof createTestApp>>
export type Opts = { role?: string; userId?: string; empresaId?: string | null }
export const PAY = '/api/payroll'

export const get = (t: App, path: string, o: Opts = {}) => t.request(PAY + path, o)
export const post = (t: App, path: string, body: unknown = {}, o: Opts = {}) => t.request(PAY + path, { method: 'POST', body, ...o })
export const put = (t: App, path: string, body: unknown, o: Opts = {}) => t.request(PAY + path, { method: 'PUT', body, ...o })

export async function ok(res: Promise<{ status: number; json: any }>, what: string, status = 201) {
  const r = await res
  if (r.status !== status) throw new Error(`${what} -> ${r.status} ${JSON.stringify(r.json)}`)
  return r.json
}

// Platform with payroll active, starting concepts and the legal values of the program.
export async function setup() {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'payroll'] })
  await ok(t.request('/api/empresa-modules/empresa-test/payroll', { method: 'PUT', body: { enabled: true } }), 'activate', 200)
  await ok(post(t, '/params/defaults'), 'defaults', 200)
  return t
}

// Employee with a salary since the hire date. Data is made up.
export async function employee(t: App, code: string, salary: string, over: Record<string, unknown> = {}): Promise<string> {
  const hireDate = (over.hireDate as string) ?? '2020-01-15'
  const e = await ok(post(t, '/employees', { code, firstName: 'Ana', firstSurname: `Prueba ${code}`, hireDate, ...over }), `employee ${code}`)
  await ok(post(t, `/employees/${e.id}/salaries`, { effectiveFrom: hireDate, amount: salary, reason: 'Ingreso' }), `salary ${code}`)
  return e.id
}

export async function concept(t: App, code: string): Promise<string> {
  return ((await get(t, '/concepts')).json as PayConcept[]).find((c) => c.code === code)!.id
}

export async function run(t: App, period: string, fortnight: 0 | 1 | 2): Promise<string> {
  return (await ok(post(t, '/runs', { type: 'planilla', period, fortnight, payDate: `${period}-15` }), `run ${period}/${fortnight}`)).id
}

export const calc = (t: App, id: string): Promise<RunDetail> => ok(post(t, `/runs/${id}/calculate`), 'calculate', 200)
export const close = (t: App, id: string): Promise<RunDetail> => ok(post(t, `/runs/${id}/close`), 'close', 200)

export async function paid(t: App, period: string, fortnight: 0 | 1 | 2): Promise<RunDetail> {
  const id = await run(t, period, fortnight)
  await calc(t, id)
  return close(t, id)
}

// { SUELDO: '300.00', ISSS: '9.00', ... } of one employee, plus the net.
export function amounts(d: RunDetail, employeeId: string): Record<string, string> {
  const line = lineOf(d, employeeId)
  return { ...Object.fromEntries(line.items.map((i) => [i.code, i.amount!])), net: line.net! }
}
export function lineOf(d: RunDetail, employeeId: string): RunLine {
  const line = d.lines.find((l) => l.employeeId === employeeId)
  if (!line) throw new Error('employee not in the run')
  return line
}

// Accounts for every concept, entry type and net account.
export async function accounting(t: App) {
  const expense = account(t, { code: '4101', type: 'gastos', cc: true })
  const liability = account(t, { code: '2101', type: 'pasivo' })
  const net = account(t, { code: '2102', type: 'pasivo' })
  const center = await costCenter(t, 'ADM')
  const set = (key: string, value: unknown) =>
    ok(t.request('/api/empresa-settings', { method: 'PUT', body: { namespace: 'payroll', key, value } }), key, 200)
  await set('entryTypeId', await entryType(t, 'PL'))
  await set('netAccountId', net)
  for (const c of (await get(t, '/concepts')).json as PayConcept[]) {
    await ok(put(t, '/concepts/accounts', {
      conceptId: c.id, costCenterId: null,
      debitAccountId: c.kind === 'descuento' ? null : expense, creditAccountId: c.kind === 'ingreso' ? null : liability,
    }), 'account', 200)
  }
  const department = (await ok(post(t, '/departments', { code: 'ADM', name: 'Administración', costCenterId: center }), 'department')).id as string
  return { expense, liability, net, center, department }
}

export { addUser }
