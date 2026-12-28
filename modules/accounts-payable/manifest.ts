import { z } from 'zod'
import type { ModuleManifest, SettingDef } from '@accounting/shared'
import type { ServiceFactory } from '@accounting/shared/server'
import { AP_PERMISSIONS } from './permissions.js'

const setting = (key: string, label: string, schema: z.ZodType, value: unknown): SettingDef =>
  ({ namespace: 'ap', key, label, schema, default: value })
const id = z.string().nullable()

export const manifest: ModuleManifest = {
  id: 'accounts-payable',
  name: 'Cuentas por pagar',
  description: 'Compras al crédito, provisión, abonos, quedan y saldos de proveedores.',
  version: '1.0.0',
  icon: 'ArrowDownCircle',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger', 'parties'],
  navItems: [{ label: 'Cuentas por pagar', path: '/cuentas-por-pagar/documentos', icon: 'ArrowDownCircle' }],
  permissions: AP_PERMISSIONS,
  settings: [
    setting('entryTypeId', 'Tipo de partida para la provisión de compras', id, null),
    setting('payableAccountId', 'Cuenta de proveedores por omisión', id, null),
    setting('vatAccountId', 'Cuenta de IVA crédito fiscal', id, null),
    setting('vatWithheldAccountId', 'Cuenta de IVA retenido a proveedores', id, null),
    setting('vatPerceivedAccountId', 'Cuenta de IVA percibido por proveedores', id, null),
    setting('incomeTaxAccountId', 'Cuenta de renta retenida', id, null),
    setting('purchaseMovementTypeId', 'Tipo de movimiento de inventario para las compras', id, null),
    // PREGUNTAS P6: one entry for the batch, or one per document.
    setting('provisionMode', 'Partida de provisión', z.enum(['lote', 'documento']), 'lote'),
    setting('dueOnFriday', 'Pasar el vencimiento al viernes', z.boolean(), true),
    setting('agingLimits', 'Rangos de la antigüedad de saldos (días)',
      z.array(z.number().int().min(1).max(999)).min(1).max(6).refine((v) => v.every((n, i) => i === 0 || n > v[i - 1]!), 'Los rangos deben ir de menor a mayor.'),
      [30, 60, 90, 120]),
  ],
  consumes: { required: ['periods', 'sequences', 'settings', 'ledger'], optional: ['parties', 'stock', 'taxBooks'] },
  attachments: [{ entity: 'ap.document', label: 'Comprobante de compra', view: 'ap.document.view', edit: 'ap.document.edit' }],
  // contratos.md §4: how banking pays supplier documents.
  provides: {
    payables: async () => (await import('./services/payables-provider.js')).payablesProvider as ServiceFactory,
  },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  // Screens live in apps/web (static export cannot load module pages at runtime).
  pages: async () => ({}),
}
