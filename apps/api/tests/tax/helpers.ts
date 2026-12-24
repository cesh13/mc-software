import type { Db, ServiceContext, TaxBooks } from '@accounting/shared/server'
import type { TaxEntryInput, TaxEntryRequest } from '@accounting/shared'
import { createTestApp } from '../../src/testing/test-app.js'
import { writeAudit } from '../../src/lib/audit.js'

export type App = Awaited<ReturnType<typeof createTestApp>>
export type Opts = { role?: string; userId?: string; empresaId?: string | null }
export const TAX = '/api/tax'

export const get = (t: App, path: string, o: Opts = {}) => t.request(TAX + path, o)
export const post = (t: App, path: string, body: unknown = {}, o: Opts = {}) => t.request(TAX + path, { method: 'POST', body, ...o })
export const put = (t: App, path: string, body: unknown, o: Opts = {}) => t.request(TAX + path, { method: 'PUT', body, ...o })

export async function ok(res: Promise<{ status: number; json: any }>, status = 200) {
  const r = await res
  if (r.status !== status) throw new Error(`expected ${status}, got ${r.status} ${JSON.stringify(r.json)}`)
  return r.json
}

// All the numbers and names here are made up.
export async function setup() {
  const t = await createTestApp({ modules: ['parties', 'tax'] })
  await ok(t.request('/api/empresa-modules/empresa-test/tax', { method: 'PUT', body: { enabled: true } }))
  t.sqlite.prepare("insert into core_empresa_profile (empresa_id, legal_name, nit, nrc, updated_at) values (?, 'Empresa de Prueba', '0614-010101-101-0', '111111-0', 'x')").run(t.empresaId)
  const party = async (code: string, over: Record<string, unknown>) =>
    (await ok(t.request('/api/parties/parties', { body: { code, name: `Tercero ${code}`, isSupplier: true, isCustomer: true, ...over } }), 201)).id as string
  const supplier = await party('P1', { name: 'Ferretería El Clavo', nrc: '222222-1', nit: '0614-020202-102-2' })
  const other = await party('P2', { name: 'Papelería Ñandú', nrc: '333333-2', nit: '0614-030303-103-3' })
  return { t, supplier, other }
}

export const setSetting = (t: App, key: string, value: unknown, validFrom?: string) =>
  ok(t.request('/api/empresa-settings', { method: 'PUT', body: { namespace: 'tax', key, value, validFrom } }))

type Over = Partial<TaxEntryInput>
const printed = { documentClass: '1' as const, series: 'A1', resolution: '15041-RES-1' }

export const purchase = (number: string, partyId: string, over: Over = {}): TaxEntryInput => ({
  book: 'compras', documentDate: '2026-11-10', documentTypeCode: '03', number, partyId, partySnapshot: {},
  amounts: { internalTaxable: '100.00', internalVat: '13.00' },
  classification: { operationType: '1', costClass: '1', sector: '2', costType: '5' }, ...printed, ...over,
})
export const sale = (number: string, partyId: string, over: Over = {}): TaxEntryInput => ({
  book: 'ventas_contribuyente', documentDate: '2026-11-12', documentTypeCode: '03', number, partyId, partySnapshot: {},
  amounts: { taxable: '200.00', vat: '26.00' }, ...printed, ...over,
})
export const consumer = (number: string, gross: string, over: Over = {}): TaxEntryInput => ({
  book: 'ventas_consumidor', documentDate: '2026-11-12', documentTypeCode: '01', number, partySnapshot: {},
  amounts: { taxableGross: gross }, ...printed, ...over,
})
export const dteOf = (n: number, seal = `SELLO${n}`) => ({
  generationCode: `0000000${n}-AAAA-4AAA-8AAA-00000000000${n}`, controlNo: `DTE-03-M001P001-00000000000000${n}`, seal,
})
export const mk = async (t: App, body: TaxEntryInput, o: Opts = {}) => ok(post(t, '/entries', body, o), 201)
export const total = (t: App, table = 'tax_entries') => (t.sqlite.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n

// The contract as another module uses it.
export function books(t: App, db: Db = t.db): TaxBooks {
  const ctx: ServiceContext = {
    db, empresaId: t.empresaId, userId: 'user-test', role: 'digitador',
    audit: (entry, tx) => writeAudit(tx ?? db, { userId: 'user-test', empresaId: t.empresaId }, entry),
  }
  return t.directory.forActive(new Set(['parties', 'tax'])).require<TaxBooks>('taxBooks', ctx)
}
export const request = (sourceRef: string, entry: TaxEntryInput): TaxEntryRequest => ({ ...entry, sourceModule: 'cxp', sourceRef })
export function codeOf(fn: () => unknown): string {
  try { fn() } catch (e) { return (e as { code?: string }).code ?? (e as Error).name }
  return 'no_error'
}
