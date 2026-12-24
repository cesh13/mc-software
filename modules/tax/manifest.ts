import { z } from 'zod'
import { INCOME_TYPES, TAX_NS, type ModuleManifest } from '@accounting/shared'
import type { ServiceFactory } from '@accounting/shared/server'
import { TAX_PERMISSIONS } from './permissions.js'

const text = z.string().trim().max(80)

export const manifest: ModuleManifest = {
  id: 'tax',
  name: 'IVA',
  description: 'Libros de compras y ventas, renta retenida y anexos para Hacienda.',
  version: '1.0.0',
  icon: 'Landmark',
  alwaysOn: false,
  dependsOn: ['parties'],
  navItems: [{ label: 'IVA', path: '/iva/compras', icon: 'Landmark' }],
  permissions: TAX_PERMISSIONS,
  // Rates and thresholds are TAX_RATE_SETTINGS, registered by the core.
  settings: [
    {
      namespace: TAX_NS, key: 'advanceRate', label: 'Anticipo a cuenta de IVA (%)', dated: true,
      schema: z.string().regex(/^\d{1,2}(\.\d{1,4})?$/, 'Escriba un porcentaje.'), default: '2',
    },
    {
      namespace: TAX_NS, key: 'ratesConfirmed', label: 'Tasas y formatos confirmados por el contador',
      schema: z.object({ by: text.min(1), date: z.string() }).nullable(), default: null,
    },
    {
      namespace: TAX_NS, key: 'defaultIncomeType', label: 'Tipo de ingreso habitual en ventas',
      schema: z.string().refine((v) => v in INCOME_TYPES), default: '3',
    },
    {
      namespace: TAX_NS, key: 'annexEncoding', label: 'Codificación de los archivos para Hacienda',
      schema: z.enum(['windows-1252', 'utf-8']), default: 'windows-1252',
    },
    {
      namespace: TAX_NS, key: 'signers', label: 'Firmas de los libros',
      schema: z.array(z.object({ name: text, title: text })).max(2), default: [],
    },
    { namespace: TAX_NS, key: 'vatCreditAccountId', label: 'Cuenta de IVA crédito fiscal', schema: z.string().nullable(), default: null },
    { namespace: TAX_NS, key: 'vatDebitAccountId', label: 'Cuenta de IVA débito fiscal', schema: z.string().nullable(), default: null },
  ],
  consumes: { required: ['periods', 'settings'], optional: ['parties', 'ledger'] },
  // contratos.md §5: how purchases and sales reach the books.
  provides: {
    taxBooks: async () => (await import('./services/provider.js')).taxBooks as ServiceFactory,
  },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  // Screens live in apps/web (static export cannot load module pages at runtime).
  pages: async () => ({}),
}
