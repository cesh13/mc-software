import { z } from 'zod'
import { FA_NAMESPACE, FA_POST_MODES, type ModuleManifest } from '@accounting/shared'
import { FA_PERMISSIONS } from './permissions.js'

export const manifest: ModuleManifest = {
  id: 'fixed-assets',
  name: 'Activo fijo',
  description: 'Activos, clasificaciones, áreas, responsables y depreciación mensual con su partida.',
  version: '1.0.0',
  icon: 'Building2',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger', 'parties'],
  navItems: [{ label: 'Activo fijo', path: '/activo-fijo/activos', icon: 'Building2' }],
  permissions: FA_PERMISSIONS,
  attachments: [{ entity: 'fa.asset', label: 'Activo fijo', view: 'fa.asset.view', edit: 'fa.asset.manage' }],
  settings: [
    {
      namespace: FA_NAMESPACE, key: 'entryTypeId',
      label: 'Tipo de partida para la depreciación',
      schema: z.string().nullable(), default: null,
    },
    {
      namespace: FA_NAMESPACE, key: 'postToGl',
      label: 'Contabilizar la depreciación',
      schema: z.boolean(), default: true,
    },
    {
      namespace: FA_NAMESPACE, key: 'postMode',
      label: 'Detalle de la partida de depreciación',
      schema: z.enum(FA_POST_MODES), default: 'agrupada',
    },
    {
      namespace: FA_NAMESPACE, key: 'depreciateRetirementMonth',
      label: 'Depreciar el mes en que se retira un activo',
      schema: z.boolean(), default: true,
    },
  ],
  consumes: { required: ['periods', 'settings', 'ledger'], optional: ['parties'] },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  // Screens live in apps/web (static export cannot load module pages at runtime).
  pages: async () => ({}),
}
