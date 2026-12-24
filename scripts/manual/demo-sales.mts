// Made-up sales, collections and electronic documents (simulated service: nothing leaves the machine).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Api = (path: string, json?: unknown, method?: string) => Promise<any>
type Ids = Record<string, string>

export const SALES_MODULES = ['tax', 'accounts-receivable', 'dte', 'sales']
const ACCOUNTS: [code: string, name: string, type: string, parent: string][] = [
  ['110103', 'Cheques postfechados', 'activo', '1101'], ['110202', 'IVA retenido por clientes', 'activo', '1102'],
  ['210102', 'IVA débito fiscal', 'pasivo', '2101'], ['210103', 'IVA percibido', 'pasivo', '2101'],
  ['510103', 'Exportaciones', 'ingresos', '5101'], ['510104', 'Devoluciones y rebajas', 'ingresos', '5101'], ['510105', 'Fletes cobrados', 'ingresos', '5101'],
]

export async function seedSales(api: Api, x: { empresa: string; acc: Ids; type: Ids; wh: Ids; mt: Ids; item: Ids }): Promise<void> {
  const { acc, wh, item } = x
  const today = new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10)
  for (const m of SALES_MODULES) await api(`/api/empresa-modules/${x.empresa}/${m}`, { enabled: true }, 'PUT')
  for (const [code, name, type, parentCode] of ACCOUNTS) acc[code] = (await api('/api/chart-of-accounts/accounts', { code, name, type, parentCode, isDetail: true })).id
  await api(`/api/empresa-profile/${x.empresa}`, {
    legalName: 'Comercial El Ejemplo, S.A. de C.V.', nit: '0614-010190-101-1', nrc: '100000-1', giro: 'Venta de papelería', economicActivityCode: '47610',
    departmentCode: '06', municipalityCode: '23', districtCode: '14', address: 'Calle de Muestra 100', phone: '22220000', email: 'ventas@ejemplo.com',
  }, 'PUT')

  const entryType = (await api('/api/general-ledger/entry-types', { code: 'VE', name: 'VENTAS Y COBROS' })).id
  const back = (await api('/api/inventory/movement-types', { code: 'DV', name: 'Devolución de cliente', direction: 'in', kind: 'otro', counterAccountId: acc['410101'] })).id
  const set = async (namespace: string, values: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(values)) await api('/api/empresa-settings', { namespace, key, value }, 'PUT')
  }
  await set('sales', {
    entryTypeId: entryType, cashAccountId: acc['110101'], salesAccountC: acc['510101'], salesAccountF: acc['510101'], salesAccountE: acc['510103'],
    returnsAccountId: acc['510104'], freightAccountId: acc['510105'], vatAccountId: acc['210102'], vatWithheldAccountId: acc['110202'], vatPerceivedAccountId: acc['210103'],
    saleMovementTypeId: x.mt.SV, returnMovementTypeId: back,
  })
  await set('accounts-receivable', {
    entryTypeId: entryType, receivableAccountId: acc['110201'], cashAccountId: acc['110101'], checksAccountId: acc['110103'], electronicAccountId: acc['110102'],
  })
  await set('dte', { responsible: { name: 'Ana Ejemplo', docType: '13', docNumber: '00000000-0' } })

  const establishmentId = (await api('/api/dte/establishments', { name: 'Casa matriz', code: 'M001', pos: 'P001' })).id
  const series: Ids = {}
  for (const [code, name, type] of [['CF', 'Crédito fiscal', 'C'], ['FA', 'Factura', 'F'], ['EX', 'Exportación', 'E'], ['NC', 'Nota de crédito', 'NC'], ['ND', 'Nota de débito', 'ND']] as const) {
    series[code] = (await api('/api/sales/series', { code, name, type, prefix: '', establishmentId })).id
  }
  const prices: Record<string, string> = { 'A-001': '5.25', 'A-002': '2.90', 'A-003': '0.15', 'A-004': '9.95' }
  for (const [code, price] of Object.entries(prices)) {
    await api(`/api/sales/items/${item[code]}`, { price, tax: 'gravado', unitCode: '59', salesAccountId: null }, 'PUT')
  }
  const list = (await api('/api/sales/price-lists', { code: 'MAY', name: 'Mayoristas' })).id
  const seller = (await api('/api/accounts-receivable/salespeople', { code: 'V1', name: 'Eva Inventada' })).id
  const customer = async (code: string, name: string, nrc: string, nit: string, terms: Record<string, unknown> = {}) => {
    const id = (await api('/api/parties/parties', {
      code, kind: 'company', name, isCustomer: true, nrc, nit, economicActivityCode: '47610', departmentCode: '06', municipalityCode: '23', districtCode: '14',
      address: 'Avenida Inventada 25', phone: '22221111', email: `${code.toLowerCase()}@ejemplo.com`,
    })).id
    await api(`/api/accounts-receivable/customers/${id}/terms`, { creditDays: 30, salespersonId: seller, ...terms }, 'PUT')
    return id as string
  }
  const school = await customer('C002', 'Colegio Imaginario', '100004-0', '0614-010190-102-2', { creditLimit: '500.00', priceListId: list })
  const office = await customer('C003', 'Oficinas de Prueba, S.A. de C.V.', '100005-0', '0614-010190-103-3', { creditLimit: '1000.00' })

  const sell = (serie: string, partyId: string | null, lines: [string, string][], extra: Record<string, unknown> = {}) =>
    api('/api/sales/documents', {
      seriesId: series[serie], date: today, partyId, condition: 'credito', creditDays: 30, salespersonId: seller, warehouseId: wh.B1, ...extra,
      lines: lines.map(([i, quantity]) => ({ itemId: item[i], quantity, unitPrice: prices[i] })),
    })
  const first = await sell('CF', school, [['A-001', '10'], ['A-002', '6']])
  await sell('CF', office, [['A-001', '8'], ['A-003', '100']], { purchaseOrder: 'OC-118' })
  await sell('FA', null, [['A-003', '25']], { condition: 'contado', creditDays: null })
  await sell('CF', school, [['A-003', '150']])
  await api('/api/sales/documents/credit-notes', { seriesId: series.NC, date: today, originalId: first.id, reason: 'devolucion', lines: [{ lineId: first.lines[1].id, quantity: '2' }] })

  const pending = (await api(`/api/accounts-receivable/documents?partyId=${office}`)) as { id: string; balance: string }[]
  await api('/api/accounts-receivable/receipts', { partyId: office, date: today, form: 'EF', amount: '30.00', applications: [{ documentId: pending[0]!.id, amount: '30.00' }] })
  await api('/api/accounts-receivable/receipts', { partyId: school, date: today, form: 'CH', amount: '25.00', bank: 'Banco Ejemplo', checkNumber: '1045', applications: [] })
}
