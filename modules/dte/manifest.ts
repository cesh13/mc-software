import { z } from 'zod'
import { DTE_ENVIRONMENTS, DTE_NUMBERING_SCOPES, type ModuleManifest } from '@accounting/shared'
import type { ServiceFactory } from '@accounting/shared/server'
import { DTE_PERMISSIONS } from './permissions.js'

const responsible = z.object({
  name: z.string().trim().min(3, 'Escriba el nombre.').max(100),
  docType: z.enum(['36', '13', '37', '03', '02']),
  docNumber: z.string().trim().min(5, 'Escriba el número de documento.').max(20),
})

export const manifest: ModuleManifest = {
  id: 'dte',
  name: 'Factura electrónica',
  description: 'Emisión, envío a Hacienda, invalidación y contingencia de documentos electrónicos.',
  version: '1.0.0',
  icon: 'FileCheck',
  alwaysOn: false,
  dependsOn: [],
  navItems: [{ label: 'Factura electrónica', path: '/dte/documentos', icon: 'FileCheck' }],
  permissions: DTE_PERMISSIONS,
  settings: [
    // 'simulado' sends nothing out of this computer; the other two need credentials.
    { namespace: 'dte', key: 'environment', label: 'Ambiente de Hacienda', schema: z.enum(DTE_ENVIRONMENTS), default: 'simulado' },
    { namespace: 'dte', key: 'waitSeconds', label: 'Segundos de espera por la respuesta al facturar', schema: z.number().int().min(1).max(60), default: 20 },
    { namespace: 'dte', key: 'responsible', label: 'Responsable de invalidaciones y contingencias', schema: responsible.nullable(), default: null },
    // Normativa 2.0 §7.1.2: one correlative for the empresa or per establishment, back to 1
    // every year. Per point of sale and type needs a resolution from Hacienda (MS-59).
    { namespace: 'dte', key: 'numberingScope', label: 'Correlativo del número de control', schema: z.enum(DTE_NUMBERING_SCOPES), default: 'establecimiento' },
    { namespace: 'dte', key: 'invalidationMonths', label: 'Meses para invalidar facturas y exportaciones', schema: z.number().int().min(1).max(24), default: 3 },
    {
      namespace: 'dte', key: 'invalidationBusinessDays', label: 'Días hábiles del mes siguiente para invalidar créditos fiscales y notas',
      schema: z.number().int().min(1).max(20), default: 10,
    },
  ],
  consumes: { required: ['settings', 'sequences', 'secrets', 'empresaProfile'], optional: ['taxBooks'] },
  provides: { dte: async () => (await import('./services/provider.js')).dteProvider as ServiceFactory },
  jobs: [{ id: 'dte.queue', everyMs: 15_000, load: async () => (await import('./services/provider.js')).runQueue }],
  schema: async () => (await import('./schema.js')).default,
  router: async () => (await import('./routes.js')).default,
  pages: async () => ({}),
}
