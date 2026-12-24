import { z } from 'zod'
import type { ModuleManifest } from '@accounting/shared'
import { PAY_PERMISSIONS } from './permissions.js'

export const manifest: ModuleManifest = {
  id: 'payroll',
  name: 'Planilla',
  description: 'Empleados, planilla quincenal o mensual, aguinaldo, vacaciones, liquidaciones y archivos de ley.',
  version: '1.0.0',
  icon: 'Users',
  alwaysOn: false,
  dependsOn: ['chart-of-accounts', 'general-ledger'],
  navItems: [{ label: 'Planilla', path: '/planilla/planillas', icon: 'Users' }],
  permissions: PAY_PERMISSIONS,
  settings: [
    { namespace: 'payroll', key: 'entryTypeId', label: 'Tipo de partida para la planilla', schema: z.string().nullable(), default: null },
    { namespace: 'payroll', key: 'netAccountId', label: 'Cuenta de salarios por pagar o banco (líquido a pagar)', schema: z.string().nullable(), default: null },
    { namespace: 'payroll', key: 'employerIsss', label: 'Número patronal del ISSS', schema: z.string().regex(/^(\d{9})?$/, 'Lleva 9 dígitos.'), default: '' },
    { namespace: 'payroll', key: 'workCenter', label: 'Código del centro de trabajo en el ISSS', schema: z.string().regex(/^\d{3}$/, 'Lleva 3 dígitos.'), default: '001' },
  ],
  consumes: { required: ['periods', 'settings', 'ledger'] },
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  // Screens live in apps/web (static export cannot load module pages at runtime).
  pages: async () => ({}),
}
