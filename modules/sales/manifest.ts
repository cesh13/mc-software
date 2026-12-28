import { z } from 'zod'
import { INCOME_TYPES, type ModuleManifest, type SettingDef } from '@accounting/shared'
import { SAL_PERMISSIONS } from './permissions.js'

const setting = (key: string, label: string, schema: z.ZodType, value: unknown): SettingDef =>
  ({ namespace: 'sales', key, label, schema, default: value })
const id = z.string().nullable()

export const manifest: ModuleManifest = {
  id: 'sales',
  name: 'Facturación',
  description: 'Créditos fiscales, facturas, exportaciones y notas, con precios y series.',
  version: '1.0.0',
  icon: 'Receipt',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger', 'parties', 'inventory'],
  navItems: [{ label: 'Facturación', path: '/ventas/documentos', icon: 'Receipt' }],
  permissions: SAL_PERMISSIONS,
  settings: [
    setting('postToGl', 'Contabilizar las ventas', z.boolean(), true),
    setting('entryTypeId', 'Tipo de partida para las ventas', id, null),
    setting('salesAccountC', 'Cuenta de ventas con crédito fiscal', id, null),
    setting('salesAccountF', 'Cuenta de ventas con factura', id, null),
    setting('salesAccountE', 'Cuenta de exportaciones', id, null),
    setting('returnsAccountId', 'Cuenta de devoluciones y rebajas sobre ventas', id, null),
    setting('debitNoteAccountId', 'Cuenta de notas de débito (vacía: la de crédito fiscal)', id, null),
    setting('vatAccountId', 'Cuenta de IVA débito fiscal', id, null),
    setting('vatWithheldAccountId', 'Cuenta de IVA retenido por clientes', id, null),
    setting('vatPerceivedAccountId', 'Cuenta de IVA percibido por pagar', id, null),
    setting('freightAccountId', 'Cuenta de fletes y seguros cobrados', id, null),
    setting('cashAccountId', 'Cuenta de caja para ventas sin cliente registrado', id, null),
    setting('saleMovementTypeId', 'Tipo de movimiento de inventario para las ventas', id, null),
    setting('returnMovementTypeId', 'Tipo de movimiento de inventario para las devoluciones', id, null),
    setting('damagedWarehouseId', 'Bodega para producto vencido o averiado (vacía: la de la venta)', id, null),
    // PREGUNTAS P21: INV64 rounds VAT on the document, not on each line.
    setting('vatRounding', 'Redondeo del IVA', z.enum(['total', 'linea']), 'total'),
    // Below it Hacienda forbids asking (notice of 05/09/2024, Código Tributario art. 119-G b).
    setting('identifyBuyerFrom', 'Monto desde el que la factura exige identificar al cliente', z.string().regex(/^\d+(\.\d{1,2})?$/, 'Monto inválido.'), '25000.00'),
    setting('incomeType', 'Tipo de ingreso para renta', z.string().refine((v) => v in INCOME_TYPES, 'Tipo inválido.'), '3'),
  ],
  consumes: {
    required: ['periods', 'sequences', 'settings', 'ledger', 'parties', 'stock'], optional: ['receivables', 'dte', 'taxBooks'],
  },
  provides: {},
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  pages: async () => ({}),
}
