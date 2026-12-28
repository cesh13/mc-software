import type { PermissionDef } from '@accounting/shared'

const DOCS = 'Factura electrónica: documentos'
const CONFIG = 'Factura electrónica: configuración'

export const DTE_PERMISSIONS: PermissionDef[] = [
  { id: 'dte.document.view', label: 'Consultar documentos electrónicos', group: DOCS, packages: ['capture', 'reports'] },
  { id: 'dte.document.retry', label: 'Reenviar y consultar en Hacienda', group: DOCS, packages: ['capture'] },
  { id: 'dte.contingency.enter', label: 'Entrar y salir de contingencia', group: DOCS, packages: ['supervise'] },
  { id: 'dte.settings.view', label: 'Consultar establecimientos y ambiente', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'dte.settings.manage', label: 'Cambiar establecimientos, ambiente y credenciales', group: CONFIG, packages: ['supervise'] },
]
