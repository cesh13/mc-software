import { z } from 'zod'
import type { ModuleManifest } from '@accounting/shared'
import type { ServiceFactory } from '@accounting/shared/server'
import { INV_PERMISSIONS } from './permissions.js'

export const manifest: ModuleManifest = {
  id: 'inventory',
  name: 'Inventario',
  description: 'Productos, bodegas, movimientos, kárdex y costo promedio.',
  version: '1.0.0',
  icon: 'Package',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger', 'parties'],
  navItems: [{ label: 'Inventario', path: '/inventario/movimientos', icon: 'Package' }],
  permissions: INV_PERMISSIONS,
  settings: [
    {
      namespace: 'inventory', key: 'entryTypeId',
      label: 'Tipo de partida para los movimientos de inventario',
      schema: z.string().nullable(), default: null,
    },
    {
      namespace: 'inventory', key: 'postToGl',
      label: 'Contabilizar los movimientos de inventario',
      schema: z.boolean(), default: true,
    },
    {
      namespace: 'inventory', key: 'negativeStock',
      label: 'Salidas sin existencia suficiente',
      schema: z.enum(['bloquear', 'permitir']), default: 'bloquear',
    },
    {
      namespace: 'inventory', key: 'countInTypeId',
      label: 'Tipo de movimiento para los sobrantes de la toma física',
      schema: z.string().nullable(), default: null,
    },
    {
      namespace: 'inventory', key: 'countOutTypeId',
      label: 'Tipo de movimiento para los faltantes de la toma física',
      schema: z.string().nullable(), default: null,
    },
  ],
  consumes: { required: ['periods', 'sequences', 'settings', 'ledger'], optional: ['parties'] },
  // contratos.md §3: how sales, purchases and production move stock.
  provides: {
    stock: async () => (await import('./services/stock-provider.js')).stockProvider as ServiceFactory,
  },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  // Screens live in apps/web (static export cannot load module pages at runtime).
  pages: async () => ({}),
}
