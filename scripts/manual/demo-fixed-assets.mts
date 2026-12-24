// Made-up fixed assets for the manual: a purchase posted in November, one posted month
// of depreciation and December left ready to calculate.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Api = (path: string, json?: unknown, method?: string) => Promise<any>
type Ids = Record<string, string>
type AddAccount = (code: string, name: string, type: string, parentCode: string | null, isDetail?: boolean, requiresCostCenter?: boolean) => Promise<void>

export async function seedFixedAssets(api: Api, add: AddAccount, ids: { acc: Ids; type: Ids; cc: Ids; supplier: string }) {
  const { acc, type, cc, supplier } = ids
  await add('12', 'ACTIVO NO CORRIENTE', 'activo', '1')
  await add('1201', 'PROPIEDAD, PLANTA Y EQUIPO', 'activo', '12')
  await add('120101', 'Mobiliario y equipo de oficina', 'activo', '1201', true)
  await add('120102', 'Equipo de cómputo', 'activo', '1201', true)
  await add('1202', 'DEPRECIACIÓN ACUMULADA', 'activo', '12')
  await add('120201', 'Depreciación de mobiliario', 'activo', '1202', true)
  await add('120202', 'Depreciación de equipo de cómputo', 'activo', '1202', true)
  await add('410203', 'Depreciación del mes', 'gastos', '4102', true, true)

  const GL = '/api/general-ledger'
  type.DP ??= (await api(`${GL}/entry-types`, { code: 'DP', name: 'DEPRECIACIÓN' })).id
  await api(`${GL}/entries`, {
    period: '2026-11', entryTypeId: type.PD, date: '2026-11-03', concept: 'COMPRA DE MOBILIARIO Y EQUIPO', status: 'aplicada',
    lines: [['120101', '900.00', '0.00'], ['120102', '2160.00', '0.00'], ['110102', '0.00', '3060.00']]
      .map(([a, debit, credit]) => ({ accountId: acc[a!], detail: 'Compra según factura', debit, credit, costCenterId: null })),
  })

  const FA = '/api/fixed-assets'
  await api('/api/empresa-settings', { namespace: 'fixed-assets', key: 'entryTypeId', value: type.DP }, 'PUT')
  const category = async (code: string, name: string, asset: string, accum: string, defaultLifeMonths: number): Promise<string> =>
    (await api(`${FA}/categories`, {
      code, name, defaultLifeMonths, assetAccountId: acc[asset], accumAccountId: acc[accum], expenseAccountId: acc['410203'],
    })).id
  const furniture = await category('MOB', 'Mobiliario de oficina', '120101', '120201', 60)
  const computers = await category('COM', 'Equipo de cómputo', '120102', '120202', 24)
  const office: string = (await api(`${FA}/locations`, { code: 'OFI', name: 'Oficina' })).id
  const shop: string = (await api(`${FA}/locations`, { code: 'SALA', name: 'Sala de ventas' })).id
  const custodian: string = (await api(`${FA}/custodians`, { code: 'R01', name: 'Beto Muestra' })).id
  for (const [code, name, categoryId, locationId, center, cost, life] of [
    ['COM-001', 'Computadora portátil', computers, office, 'ADM', '1200.00', 24],
    ['COM-002', 'Computadora de caja', computers, shop, 'VTA', '960.00', 24],
    ['MOB-001', 'Escritorio ejecutivo', furniture, office, 'ADM', '540.00', 60],
    ['MOB-002', 'Vitrina de exhibición', furniture, shop, 'VTA', '360.00', 60],
  ] as const) {
    await api(`${FA}/assets`, {
      code, name, categoryId, locationId, custodianId: custodian, costCenterId: cc[center], supplierId: supplier,
      acquisitionDate: '2026-11-03', acquisitionCost: cost, usefulLifeMonths: life,
    })
  }
  await api(`${FA}/runs`, { period: '2026-11' })
}
