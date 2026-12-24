import type { PermissionDef } from '@accounting/shared'

const DOCS = 'Cuentas por cobrar: cartera'
const RECEIPTS = 'Cuentas por cobrar: cobros'
const REPORTS = 'Cuentas por cobrar: reportes'
const CONFIG = 'Cuentas por cobrar: configuración'

export const AR_PERMISSIONS: PermissionDef[] = [
  { id: 'ar.document.view', label: 'Consultar cartera y saldos', group: DOCS, packages: ['capture', 'reports'] },
  { id: 'ar.document.create', label: 'Grabar cargos y abonos internos', group: DOCS, packages: ['supervise'] },
  { id: 'ar.document.void', label: 'Anular cargos y abonos internos', group: DOCS, packages: ['supervise'] },
  { id: 'ar.receipt.view', label: 'Consultar recibos y remesas', group: RECEIPTS, packages: ['capture', 'reports'] },
  { id: 'ar.receipt.create', label: 'Grabar recibos y aplicar saldos a favor', group: RECEIPTS, packages: ['capture'] },
  { id: 'ar.receipt.void', label: 'Anular recibos, rechazar cheques y quitar aplicaciones', group: RECEIPTS, packages: ['supervise'] },
  { id: 'ar.deposit.create', label: 'Grabar remesas al banco', group: RECEIPTS, packages: ['capture'] },
  { id: 'ar.deposit.void', label: 'Anular remesas', group: RECEIPTS, packages: ['supervise'] },
  { id: 'ar.report.view', label: 'Ver estados de cuenta y antigüedad de saldos', group: REPORTS, packages: ['reports'] },
  { id: 'ar.report.export', label: 'Exportar reportes de cuentas por cobrar', group: REPORTS, packages: ['reports'] },
  { id: 'ar.terms.view', label: 'Consultar condiciones de clientes y vendedores', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'ar.terms.manage', label: 'Cambiar crédito de clientes y vendedores', group: CONFIG, packages: ['supervise'] },
  { id: 'ar.period.close', label: 'Cerrar mes de cuentas por cobrar', group: CONFIG, packages: ['supervise'] },
  { id: 'ar.period.reopen', label: 'Reabrir mes de cuentas por cobrar', group: CONFIG, packages: ['supervise'] },
]
