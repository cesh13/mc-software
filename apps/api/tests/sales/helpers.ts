import assert from 'node:assert/strict'
import { taxEntryRequest, type ModuleManifest, type TaxEntryRequest } from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { Hono } from 'hono'
import { createTestApp } from '../../src/testing/test-app.js'
import { account, entryType } from '../general-ledger/fixtures.js'

export type App = Awaited<ReturnType<typeof createTestApp>>
type Opts = { role?: string; userId?: string; method?: string }

export const today = new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10)

export async function ok(t: App, url: string, body?: unknown, method?: string) {
  const r = await t.request(url, { body, method })
  if (r.status >= 300) throw new Error(`${url} -> ${r.status} ${JSON.stringify(r.json)}`)
  return r.json
}

// Stands in for the VAT books: checks what sales register and keeps it.
export type Book = { entries: Map<string, TaxEntryRequest>; voided: { ref: string; kind?: string }[]; seals: Map<string, string>; fail: boolean }
function booksModule(book: Book): ModuleManifest {
  return {
    id: 'tax-fake', name: 'Libros de prueba', version: '1', alwaysOn: true, dependsOn: [], navItems: [], permissions: [], settings: [],
    description: '', icon: 'Book', consumes: { required: [] },
    provides: {
      taxBooks: async () => () => ({
        register(req: TaxEntryRequest) {
          if (book.fail) throw new RuleError('Mes cerrado.', 409, 'period_closed')
          taxEntryRequest.parse(req)
          book.entries.set(req.sourceRef, req)
          return { taxEntryId: req.sourceRef }
        },
        void: (ref: { sourceRef: string }, _reason: string, kind?: string) => void book.voided.push({ ref: ref.sourceRef, kind }),
        updateDte: (ref: { sourceRef: string }, dte: { seal?: string | null }) => void book.seals.set(ref.sourceRef, dte.seal!),
        find: () => null,
      }),
    },
    schema: async () => ({}), router: async () => new Hono(), pages: async () => ({}),
  } as unknown as ModuleManifest
}

const PROFILE = {
  legalName: 'Comercial Ejemplo, S.A. de C.V.', nit: '0614-010190-101-1', nrc: '1234-5', giro: 'Venta de productos', economicActivityCode: '01111',
  departmentCode: '06', municipalityCode: '23', districtCode: '14', address: 'Calle de Prueba 1', phone: '22220000', email: 'empresa@example.com',
}

export async function setup(o: { ar?: boolean; dte?: boolean; tax?: boolean } = {}) {
  const [ar, dte] = [o.ar ?? true, o.dte ?? true]
  const book: Book = { entries: new Map(), voided: [], seals: new Map(), fail: false }
  // `tax`: the real VAT module instead of the stand-in.
  const on = ['inventory', ...(o.tax ? ['tax'] : []), ...(ar ? ['accounts-receivable'] : []), ...(dte ? ['dte'] : []), 'sales']
  const t = await createTestApp({ modules: ['chart-of-accounts', 'general-ledger', 'parties', ...on], extraManifests: o.tax ? [] : [booksModule(book)] })
  for (const id of on) await ok(t, `/api/empresa-modules/empresa-test/${id}`, { enabled: true }, 'PUT')
  await ok(t, '/api/empresa-profile/empresa-test', PROFILE, 'PUT')
  const a = (code: string, type = 'activo') => account(t, { code, type })
  const acc = {
    cash: a('1101'), bank: a('1102'), checks: a('1103'), inventory: a('1104'), customers: a('1105'), withheld: a('1106'), suppliers: a('2101', 'pasivo'),
    vat: a('2102', 'pasivo'), perceived: a('2103', 'pasivo'), salesC: a('4101', 'ingresos'), salesF: a('4102', 'ingresos'), salesE: a('4103', 'ingresos'),
    returns: a('4104', 'ingresos'), freight: a('4105', 'ingresos'), cogs: a('5101', 'gastos'),
  }
  const set = (namespace: string, key: string, value: unknown) => ok(t, '/api/empresa-settings', { namespace, key, value }, 'PUT')
  const inv = (path: string, body: unknown) => ok(t, `/api/inventory${path}`, body)
  await set('inventory', 'entryTypeId', await entryType(t, 'IN'))
  const wh = (await inv('/warehouses', { code: '1', name: 'Bodega central' })).id as string
  const whBad = (await inv('/warehouses', { code: '9', name: 'Averías' })).id as string
  const group = (await inv('/groups', { code: 'G1', name: 'Mercadería', inventoryAccountId: acc.inventory, cogsAccountId: acc.cogs })).id
  const type = async (code: string, direction: string, kind: string, counterAccountId?: string) =>
    (await inv('/movement-types', { code, name: `Tipo ${code}`, direction, kind, counterAccountId })).id as string
  const purchase = await type('EC', 'in', 'compra', acc.suppliers)
  const itemId = async (code: string, over = {}) => (await inv('/items', { code, name: `Producto ${code}`, groupId: group, ...over })).id as string
  const items = { a: await itemId('A'), b: await itemId('B'), lot: await itemId('L', { tracksLots: true }), service: await itemId('S', { isService: true }) }
  await inv('/documents', {
    typeId: purchase, date: today, warehouseId: wh,
    lines: [{ itemId: items.a, quantity: '100', unitCost: '6' }, { itemId: items.b, quantity: '100', unitCost: '2' }, { itemId: items.lot, quantity: '10', unitCost: '1', lotNo: 'L1' }],
  })
  const S = {
    entryTypeId: await entryType(t, 'VE'), salesAccountC: acc.salesC, salesAccountF: acc.salesF, salesAccountE: acc.salesE, returnsAccountId: acc.returns,
    vatAccountId: acc.vat, vatWithheldAccountId: acc.withheld, vatPerceivedAccountId: acc.perceived, freightAccountId: acc.freight, cashAccountId: acc.cash,
    saleMovementTypeId: await type('SV', 'out', 'venta'), returnMovementTypeId: await type('DV', 'in', 'devolucion_cliente').catch(() => type('DV', 'in', 'ajuste', acc.cogs)),
  }
  for (const [k, v] of Object.entries(S)) await set('sales', k, v)
  if (ar) {
    const A = { entryTypeId: await entryType(t, 'CC'), receivableAccountId: acc.customers, cashAccountId: acc.cash, checksAccountId: acc.checks, electronicAccountId: acc.bank }
    for (const [k, v] of Object.entries(A)) await set('accounts-receivable', k, v)
  }
  let est: string | null = null
  if (dte) {
    est = (await ok(t, '/api/dte/establishments', { name: 'Casa matriz', code: 'M001', pos: 'P001' })).id
    await set('dte', 'responsible', { name: 'Persona de Prueba', docType: '13', docNumber: '01234567-8' })
  }
  const series = {} as Record<'C' | 'F' | 'E' | 'NC' | 'ND', string>
  for (const k of ['C', 'F', 'E', 'NC', 'ND'] as const) {
    series[k] = (await ok(t, '/api/sales/series', { code: k, name: `Serie ${k}`, type: k, prefix: '', establishmentId: est })).id
  }
  const party = async (code: string, over: Record<string, unknown> = {}) => (await ok(t, '/api/parties/parties', {
    code, name: `Cliente ${code}`, isCustomer: true, nit: `0614-010190-${code}-1`, nrc: `9${code}-1`, economicActivityCode: '01111',
    departmentCode: '06', municipalityCode: '23', districtCode: '14', address: 'Colonia de Prueba 2', phone: '22221111', email: 'cliente@example.com', ...over,
  })).id as string
  const customer = await party('101')
  const sale = (over: Record<string, unknown> = {}, lines: Record<string, unknown>[] = [{ itemId: items.a, quantity: '10', unitPrice: '10' }]) =>
    ({ seriesId: series.C, date: today, partyId: customer, condition: 'credito', creditDays: 30, warehouseId: wh, lines, ...over })
  const sell = (body: Record<string, unknown>, req: Opts = {}) => t.request('/api/sales/documents', { body, ...req })
  const sold = async (body: Record<string, unknown>) => ok(t, '/api/sales/documents', body)
  return { t, acc, wh, whBad, items, series, party, customer, sale, sell, sold, set, book, est }
}
export type World = Awaited<ReturnType<typeof setup>>

// Entry of a document as 'code debit credit', sorted.
export const entryOf = (t: App, entryId: string) => (t.sqlite.prepare(`select a.code, l.debit, l.credit from gl_journal_lines l
  join coa_accounts a on a.id = l.account_id where l.entry_id = ? order by a.code`).all(entryId) as { code: string; debit: string; credit: string }[])
  .map((l) => `${l.code} ${l.debit} ${l.credit}`)

export const count = (t: App, table: string) => (t.sqlite.prepare(`select count(*) n from ${table}`).get() as { n: number }).n
export const stock = (t: App, itemId: string) => (t.sqlite.prepare('select quantity q from inv_cost_state where item_id = ?').get(itemId) as { q: string }).q
export function assertCode(r: { status: number; json: any }, code: string, status = 409) {
  assert.deepEqual([r.status, r.json?.code], [status, code], JSON.stringify(r.json))
}
