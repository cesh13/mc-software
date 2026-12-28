import type { PermissionDef } from '@accounting/shared'

const DOCS = 'Facturación: documentos'
const REPORTS = 'Facturación: reportes'
const CONFIG = 'Facturación: configuración'

export const SAL_PERMISSIONS: PermissionDef[] = [
  { id: 'sal.document.view', label: 'Consultar facturas y notas', group: DOCS, packages: ['capture', 'reports'] },
  { id: 'sal.document.create', label: 'Facturar', group: DOCS, packages: ['capture'] },
  { id: 'sal.note.create', label: 'Emitir notas de crédito y débito', group: DOCS, packages: ['capture'] },
  { id: 'sal.document.void', label: 'Anular facturas y notas', group: DOCS, packages: ['supervise'] },
  { id: 'sal.report.view', label: 'Ver reportes de ventas', group: REPORTS, packages: ['reports'] },
  { id: 'sal.report.export', label: 'Exportar reportes de ventas', group: REPORTS, packages: ['reports'] },
  // Sensitive: no package grants it; owner or explicit grant.
  { id: 'sal.cost.view', label: 'Ver costo y utilidad de las ventas', group: REPORTS, packages: [] },
  { id: 'sal.config.view', label: 'Consultar series, precios y datos de venta', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'sal.price.manage', label: 'Cambiar precios', group: CONFIG, packages: ['supervise'] },
  { id: 'sal.config.manage', label: 'Mantener series, listas y cuentas de venta', group: CONFIG, packages: ['supervise'] },
  { id: 'sal.period.close', label: 'Cerrar mes de facturación', group: CONFIG, packages: ['supervise'] },
  { id: 'sal.period.reopen', label: 'Reabrir mes de facturación', group: CONFIG, packages: ['supervise'] },
]
