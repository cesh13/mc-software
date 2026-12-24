import { createTestApp } from '../../src/testing/test-app.js'
import { account } from '../general-ledger/fixtures.js'
import { activate, bankSetup, ok, setSetting, type App, type Opts } from '../banking/helpers.js'

export { activate, closeMonth, entryLines, ok, setSetting, value } from '../banking/helpers.js'

export const AP = '/api/accounts-payable'
export const get = (t: App, path: string, o: Opts = {}) => t.request(AP + path, o)
export const send = (t: App, method: string, path: string, body: unknown = {}, o: Opts = {}) => t.request(AP + path, { method, body, ...o })
export const post = (t: App, path: string, body: unknown = {}, o: Opts = {}) => send(t, 'POST', path, body, o)

// Banking and payables active, with accounts, document types and two suppliers.
export async function setup(extra: string[] = []) {
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties', 'banking', 'accounts-payable', ...extra] })
  for (const m of ['banking', 'accounts-payable', ...extra]) await activate(t, m)
  const bank = await bankSetup(t)
  const acc = {
    ...bank.acc,
    payable: account(t, { code: '210101', type: 'pasivo' }), payable2: account(t, { code: '210102', type: 'pasivo' }),
    vat: account(t, { code: '110901' }), withheld: account(t, { code: '210301', type: 'pasivo' }),
    perceived: account(t, { code: '110902' }), income: account(t, { code: '210302', type: 'pasivo' }),
  }
  for (const [key, value] of Object.entries({
    entryTypeId: bank.et.out, payableAccountId: acc.payable, vatAccountId: acc.vat, vatWithheldAccountId: acc.withheld,
    vatPerceivedAccountId: acc.perceived, incomeTaxAccountId: acc.income, dueOnFriday: false,
  })) await setSetting(t, 'ap', key, value)
  const party = async (code: string) =>
    (await ok(t.request('/api/parties/parties', { method: 'POST', body: { code, name: `Proveedor ${code}`, isSupplier: true } }), 'party', 201)).id as string
  const type = async (body: Record<string, unknown>) => (await ok(post(t, '/document-types', { name: 'Tipo', ...body }), 'type', 201)).id as string
  return {
    ...bank, t, acc, s1: await party('P1'), s2: await party('P2'),
    docTypes: {
      ccf: await type({ code: 'CCF', effect: 'increase', dteType: '03' }),
      nc: await type({ code: 'NC', effect: 'decrease', isNote: true, dteType: '05' }),
      nd: await type({ code: 'ND', effect: 'increase', isNote: true, dteType: '06' }),
    },
  }
}
export type Fix = Awaited<ReturnType<typeof setup>>

let seq = 0
// A purchase of 100.00 + IVA, unless told otherwise.
export const purchase = (f: Fix, over: Record<string, unknown> = {}) => ({
  partyId: f.s1, typeId: f.docTypes.ccf, number: `F-${++seq}`, issueDate: '2026-10-05', receivedDate: '2026-10-05',
  taxable: '100.00', vat: '13.00', costLines: [{ accountId: f.acc.expense, amount: String(over['taxable'] ?? '100.00') }], ...over,
})
export const create = (f: Fix, over: Record<string, unknown> = {}) => ok(post(f.t, '/documents', purchase(f, over)), 'purchase', 201)
export const note = (f: Fix, typeId: string, appliesToId: string, amount: string, over = {}) => ({
  ...purchase(f, { typeId, appliesToId, taxable: amount, vat: '0.00' }), issueDate: '2026-10-08', receivedDate: '2026-10-08', ...over,
})
export const provide = (f: Fix, documentIds: string[], over = {}) => post(f.t, '/provisions', { documentIds, date: '2026-10-31', ...over })
export const read = (f: Fix, id: string) => ok(get(f.t, `/documents/${id}`), 'read')

// A cheque from Bancos that pays supplier documents.
export const pay = (f: Fix, payments: { documentId: string; amount: string }[], amount: string, over = {}) =>
  f.t.request('/api/banking/documents', { method: 'POST', body: {
    accountId: f.a, typeId: f.types.check, date: '2026-10-20', amount, payeeName: 'Proveedor P1', partyId: f.s1, payments, lines: [], ...over,
  } })
