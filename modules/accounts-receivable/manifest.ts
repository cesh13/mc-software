import { z } from 'zod'
import type { ModuleManifest, SettingDef } from '@accounting/shared'
import type { ServiceFactory } from '@accounting/shared/server'
import { AR_PERMISSIONS } from './permissions.js'

const setting = (key: string, label: string, schema: z.ZodType, value: unknown): SettingDef =>
  ({ namespace: 'accounts-receivable', key, label, schema, default: value })
const account = z.string().nullable()

export const manifest: ModuleManifest = {
  id: 'accounts-receivable',
  name: 'Cuentas por cobrar',
  description: 'Cartera de clientes, recibos, cheques, remesas y antigüedad de saldos.',
  version: '1.0.0',
  icon: 'ArrowUpCircle',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger', 'parties'],
  navItems: [{ label: 'Cuentas por cobrar', path: '/cobros/recibos', icon: 'ArrowUpCircle' }],
  permissions: AR_PERMISSIONS,
  settings: [
    setting('postToGl', 'Contabilizar los cobros', z.boolean(), true),
    setting('entryTypeId', 'Tipo de partida para los cobros', account, null),
    setting('receivableAccountId', 'Cuenta de clientes', account, null),
    setting('cashAccountId', 'Cuenta de caja', account, null),
    setting('checksAccountId', 'Cuenta de cheques postfechados', account, null),
    setting('electronicAccountId', 'Cuenta de tarjetas y transferencias al contado', account, null),
    setting('creditPolicy', 'Al pasar el límite de crédito o tener saldo vencido', z.enum(['ninguna', 'advertir', 'bloquear']), 'advertir'),
    setting('cashReportAmount', 'Efectivo del mes por cliente que se debe reportar', z.string().regex(/^\d+(\.\d{1,2})?$/, 'Monto inválido.'), '10000.00'),
  ],
  consumes: { required: ['periods', 'sequences', 'settings', 'ledger', 'parties'] },
  provides: { receivables: async () => (await import('./services/provider.js')).receivablesProvider as ServiceFactory },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  pages: async () => ({}),
}
