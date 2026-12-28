// Fills an empty server with made-up data, through the same API the screens use.
import { seedBancos } from './demo-bancos.mts'
import { seedFixedAssets } from './demo-fixed-assets.mts'
import { seedSales } from './demo-sales.mts'

export const DEMO_USER = { name: 'Ana Ejemplo', username: 'ana', email: 'ana@ejemplo.com', password: 'demostracion' }
export const DEMO_MODULES = ['inventory', 'banking', 'accounts-payable', 'fixed-assets']

export async function seed(base: string): Promise<string> {
  let cookie = ''
  let empresa = ''
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function api(path: string, json?: unknown, method?: string): Promise<any> {
    const res = await fetch(base + path, {
      method: method ?? (json === undefined ? 'GET' : 'POST'),
      headers: { 'content-type': 'application/json', origin: base, cookie, ...(empresa ? { 'X-Empresa-Id': empresa } : {}) },
      body: json === undefined ? undefined : JSON.stringify(json),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`)
    const set = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    if (set) cookie = set
    return text ? JSON.parse(text) : null
  }

  await api('/api/auth/sign-in/email', { email: DEMO_USER.email, password: DEMO_USER.password })
  empresa = (await api('/api/empresas', { name: 'Comercial El Ejemplo, S.A. de C.V.', siglas: 'EJEMPLO' })).id
  await api('/api/empresas', { name: 'Servicios de Muestra, S.A. de C.V.', siglas: 'MUESTRA' })
  for (const id of DEMO_MODULES) await api(`/api/empresa-modules/${empresa}/${id}`, { enabled: true }, 'PUT')

  for (const [name, username, email, role] of [['Beto Muestra', 'beto', 'beto@ejemplo.com', 'supervisor'], ['Carla Prueba', 'carla.prueba', '', 'digitador_consulta'], ['Dino Inventado', 'dino', '', 'consulta']]) {
    await api('/api/users', { name, username, email, role, password: DEMO_USER.password, empresaIds: [empresa] })
  }

  const COA = '/api/chart-of-accounts/accounts'
  const acc: Record<string, string> = {}
  const add = async (code: string, name: string, type: string, parentCode: string | null, isDetail = false, requiresCostCenter = false) => {
    acc[code] = (await api(COA, { code, name, type, parentCode, isDetail, requiresCostCenter })).id
  }
  await add('1', 'ACTIVO', 'activo', null)
  await add('11', 'ACTIVO CORRIENTE', 'activo', '1')
  await add('1101', 'EFECTIVO Y EQUIVALENTES', 'activo', '11')
  await add('110101', 'Caja general', 'activo', '1101', true)
  await add('110102', 'Banco Ejemplo, cuenta corriente', 'activo', '1101', true)
  await add('110103', 'Banco Ejemplo, cuenta de ahorro', 'activo', '1101', true)
  await add('1102', 'CUENTAS POR COBRAR', 'activo', '11')
  await add('110201', 'Clientes locales', 'activo', '1102', true)
  await add('1103', 'INVENTARIOS', 'activo', '11')
  await add('110301', 'Mercadería para la venta', 'activo', '1103', true)
  await add('1104', 'IMPUESTOS POR RECUPERAR', 'activo', '11')
  await add('110401', 'IVA crédito fiscal', 'activo', '1104', true)
  await add('110402', 'IVA percibido', 'activo', '1104', true)
  await add('2', 'PASIVO', 'pasivo', null)
  await add('21', 'PASIVO CORRIENTE', 'pasivo', '2')
  await add('2101', 'CUENTAS POR PAGAR', 'pasivo', '21')
  await add('210101', 'Proveedores locales', 'pasivo', '2101', true)
  await add('2102', 'IMPUESTOS POR PAGAR', 'pasivo', '21')
  await add('210201', 'IVA retenido a terceros', 'pasivo', '2102', true)
  await add('210202', 'Renta retenida a terceros', 'pasivo', '2102', true)
  await add('3', 'CAPITAL', 'capital', null)
  await add('31', 'CAPITAL Y RESULTADOS', 'capital', '3')
  await add('3101', 'CAPITAL SOCIAL', 'capital', '31')
  await add('310101', 'Capital social mínimo', 'capital', '3101', true)
  await add('310102', 'Utilidad o pérdida del ejercicio', 'capital', '3101', true)
  await add('4', 'GASTOS', 'gastos', null)
  await add('41', 'GASTOS DE OPERACIÓN', 'gastos', '4')
  await add('4101', 'COSTO DE VENTAS', 'gastos', '41')
  await add('410101', 'Costo de lo vendido', 'gastos', '4101', true)
  await add('410102', 'Faltantes de inventario', 'gastos', '4101', true)
  await add('4102', 'GASTOS DE ADMINISTRACIÓN', 'gastos', '41')
  await add('410201', 'Alquileres', 'gastos', '4102', true, true)
  await add('410202', 'Energía eléctrica', 'gastos', '4102', true, true)
  await add('410203', 'Gastos generales', 'gastos', '4102', true)
  await add('5', 'INGRESOS', 'ingresos', null)
  await add('51', 'INGRESOS DE OPERACIÓN', 'ingresos', '5')
  await add('5101', 'VENTAS', 'ingresos', '51')
  await add('510101', 'Ventas locales', 'ingresos', '5101', true)
  await add('510102', 'Sobrantes de inventario', 'ingresos', '5101', true)

  const GL = '/api/general-ledger'
  const type: Record<string, string> = {}
  for (const t of (await api(`${GL}/entry-types`)) as { id: string; code: string }[]) type[t.code] = t.id
  for (const [code, name] of [['PD', 'PARTIDA DE DIARIO'], ['IG', 'INGRESOS'], ['EG', 'EGRESOS'], ['IN', 'INVENTARIO'], ['CI', 'CIERRE']] as const) {
    type[code] ??= (await api(`${GL}/entry-types`, { code, name })).id
  }
  const cc: Record<string, string> = {}
  for (const [code, name] of [['ADM', 'Administración'], ['VTA', 'Sala de ventas']] as const) {
    cc[code] = (await api(`${GL}/cost-centers`, { code, name })).id
  }
  type L = [account: string, detail: string, debit: string, credit: string, center?: string]
  const entry = (t: string, date: string, concept: string, lines: L[], status = 'aplicada') =>
    api(`${GL}/entries`, {
      period: date.slice(0, 7), entryTypeId: type[t], date, concept, status,
      lines: lines.map(([a, detail, debit, credit, c]) => ({ accountId: acc[a], detail, debit, credit, costCenterId: c ? cc[c] : null })),
    })
  await entry('PD', '2026-11-02', 'APORTE INICIAL DE LOS SOCIOS', [['110102', 'Depósito inicial', '20000.00', '0.00'], ['310101', 'Aporte de los socios', '0.00', '20000.00']])
  await entry('IG', '2026-11-27', 'VENTAS DE NOVIEMBRE', [['110101', 'Ventas de contado', '3150.00', '0.00'], ['510101', 'Ventas del mes', '0.00', '3150.00']])
  for (const [date, sales] of [['2026-12-05', '1840.00'], ['2026-12-12', '2215.50'], ['2026-12-19', '2960.25']] as const) {
    await entry('IG', date, 'VENTAS DE LA SEMANA', [['110101', 'Ventas de contado', sales, '0.00'], ['510101', 'Ventas de la semana', '0.00', sales]])
  }
  await entry('EG', '2026-12-10', 'PAGO DE ENERGÍA ELÉCTRICA', [
    ['410202', 'Recibo de noviembre, oficina', '86.40', '0.00', 'ADM'], ['410202', 'Recibo de noviembre, sala', '142.75', '0.00', 'VTA'],
    ['110102', 'Transferencia 000123', '0.00', '229.15'],
  ])
  await entry('PD', '2026-12-15', 'PAGO DE ALQUILER, PENDIENTE DE COMPLETAR', [['410201', 'Alquiler de diciembre', '650.00', '0.00', 'ADM'], ['110102', 'Transferencia', '0.00', '600.00']], 'borrador')
  const last = await entry('PD', '2026-12-16', 'ALQUILER DE DICIEMBRE', [
    ['410201', 'Alquiler de la oficina', '250.00', '0.00', 'ADM'], ['410201', 'Alquiler de la sala de ventas', '400.00', '0.00', 'VTA'],
    ['110102', 'Transferencia 000131', '0.00', '650.00'],
  ])

  // The company starts in November, so only the last two months carry a budget.
  for (const [account, monthly] of [['510101', '5000.00'], ['410101', '1500.00'], ['410201', '650.00'], ['410202', '225.00']] as const) {
    const months = Array.from({ length: 12 }, (_, i) => (i < 10 ? '0.00' : monthly))
    await api(`${GL}/budgets/row`, { period: '2026-12', accountId: acc[account], months }, 'PUT')
  }

  const party = async (code: string, name: string, isSupplier: boolean, nrc: string) =>
    (await api('/api/parties/parties', { code, kind: 'company', name, isCustomer: !isSupplier, isSupplier, nrc })).id
  const supplier = await party('P001', 'Distribuidora de Muestra, S.A. de C.V.', true, '100001-0')
  const supplier2 = await party('P002', 'Papelera Inventada, S.A. de C.V.', true, '100002-0')
  await party('C001', 'Cliente de Ejemplo, S.A. de C.V.', false, '100003-0')

  const INV = '/api/inventory'
  const wh: Record<string, string> = {}
  for (const [code, name] of [['B1', 'Bodega central'], ['B2', 'Sala de ventas']] as const) wh[code] = (await api(`${INV}/warehouses`, { code, name })).id
  const group = (await api(`${INV}/groups`, { code: 'PAP', name: 'Papelería', inventoryAccountId: acc['110301'], cogsAccountId: acc['410101'] })).id
  const mt: Record<string, string> = {}
  for (const [code, name, direction, kind, account] of [
    ['EC', 'Entrada por compra', 'in', 'compra', '210101'], ['SV', 'Salida por venta', 'out', 'venta', null], ['TR', 'Transferencia', 'transfer', 'transferencia', null],
    ['EA', 'Ajuste por sobrante', 'in', 'ajuste', '510102'], ['SA', 'Ajuste por faltante', 'out', 'ajuste', '410102'], ['II', 'Inventario inicial', 'in', 'inicial', '310101'],
  ] as const) {
    mt[code] = (await api(`${INV}/movement-types`, { code, name, direction, kind, counterAccountId: account ? acc[account] : null })).id
  }
  const item: Record<string, string> = {}
  for (const [code, name, unit, minQty] of [
    ['A-001', 'Resma de papel carta', 'RESMA', '20'], ['A-002', 'Bolígrafo azul, caja de 12', 'CAJA', '10'],
    ['A-003', 'Folder manila carta', 'UNIDAD', '100'], ['A-004', 'Engrapadora de metal', 'UNIDAD', '5'],
  ] as const) {
    item[code] = (await api(`${INV}/items`, { code, name, unit, minQty, groupId: group })).id
  }
  const setting = (key: string, value: unknown) => api('/api/empresa-settings', { namespace: 'inventory', key, value }, 'PUT')
  await setting('entryTypeId', type.IN)
  await setting('countInTypeId', mt.EA)
  await setting('countOutTypeId', mt.SA)
  const doc = (t: string, date: string, lines: [string, string, string?][], extra: Record<string, unknown> = {}) =>
    api(`${INV}/documents`, {
      typeId: mt[t], date, warehouseId: wh.B1, ...extra, lines: lines.map(([i, quantity, unitCost]) => ({ itemId: item[i], quantity, unitCost: unitCost ?? null })),
    })
  await doc('EC', '2026-12-01', [['A-001', '60', '3.75'], ['A-002', '24', '1.80'], ['A-003', '500', '0.08'], ['A-004', '8', '6.50']], { partyId: supplier, reference: 'CCF 4521' })
  await doc('TR', '2026-12-03', [['A-001', '20'], ['A-002', '10']], { destWarehouseId: wh.B2 })
  await doc('SV', '2026-12-11', [['A-001', '25'], ['A-004', '4']], { reference: 'Ventas de la semana' })
  await doc('EC', '2026-12-14', [['A-001', '30', '4.05']], { partyId: supplier, reference: 'CCF 4588' })
  await api(`${INV}/counts`, { date: '2026-12-20', warehouseId: wh.B1, groupId: '', includeZero: false, notes: 'Conteo de fin de año' })
  await seedBancos(api, { acc, type, cc, suppliers: [supplier, supplier2], item, warehouse: wh.B1!, purchaseType: mt.EC! })
  await seedFixedAssets(api, add, { acc, type, cc, supplier })
  await seedSales(api, { empresa, acc, type, wh, mt, item })
  return last.id
}
