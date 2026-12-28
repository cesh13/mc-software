import { z } from 'zod'
import type { ModuleManifest } from '@accounting/shared'
import { BNK_PERMISSIONS } from './permissions.js'

const decimal = z.string().regex(/^\d{1,9}(\.\d{1,4})?$/, 'Escriba un número, por ejemplo 0.25.')

export const manifest: ModuleManifest = {
  id: 'banking',
  name: 'Bancos',
  description: 'Cuentas bancarias, cheques, remesas, notas, transferencias y conciliación.',
  version: '1.0.0',
  icon: 'Landmark',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger', 'parties'],
  navItems: [{ label: 'Bancos', path: '/bancos/documentos', icon: 'Landmark' }],
  permissions: BNK_PERMISSIONS,
  settings: [
    // Off until the accountant confirms whether the tax still applies (PREGUNTAS P22).
    { namespace: 'banking', key: 'liofRate', label: 'Impuesto a operaciones financieras (%); 0 = no se cobra', schema: decimal, default: '0', dated: true },
    { namespace: 'banking', key: 'liofThreshold', label: 'Monto desde el cual se sugiere el impuesto', schema: decimal, default: '1000', dated: true },
    { namespace: 'banking', key: 'liofAccountId', label: 'Cuenta del impuesto a operaciones financieras', schema: z.string().nullable(), default: null },
  ],
  consumes: { required: ['periods', 'sequences', 'settings', 'ledger'], optional: ['parties', 'payables'] },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  // Screens live in apps/web (static export cannot load module pages at runtime).
  pages: async () => ({}),
}
