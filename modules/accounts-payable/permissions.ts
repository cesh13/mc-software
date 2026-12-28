import type { PermissionDef } from '@accounting/shared'

const CONFIG = 'Cuentas por pagar: proveedores y tipos'
const DOCS = 'Cuentas por pagar: comprobantes'
const PAY = 'Cuentas por pagar: provisión, abonos y quedan'
const REPORTS = 'Cuentas por pagar: reportes'
const PERIODS = 'Cuentas por pagar: cierre de mes'

export const AP_PERMISSIONS: PermissionDef[] = [
  { id: 'ap.config.view', label: 'Consultar proveedores y tipos de comprobante', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'ap.config.manage', label: 'Mantener tipos de comprobante', group: CONFIG, packages: ['supervise'] },
  { id: 'ap.supplier.manage', label: 'Modificar cuentas y días de crédito de proveedores', group: CONFIG, packages: ['capture'] },
  { id: 'ap.document.view', label: 'Consultar comprobantes', group: DOCS, packages: ['capture', 'reports'] },
  { id: 'ap.document.create', label: 'Ingresar comprobantes', group: DOCS, packages: ['capture'] },
  { id: 'ap.document.edit', label: 'Modificar comprobantes sin provisionar', group: DOCS, packages: ['capture'] },
  { id: 'ap.document.void', label: 'Anular comprobantes', group: DOCS, packages: ['supervise'] },
  { id: 'ap.provision.create', label: 'Generar la provisión contable', group: PAY, packages: ['capture'] },
  { id: 'ap.provision.void', label: 'Anular una provisión', group: PAY, packages: ['supervise'] },
  { id: 'ap.payment.create', label: 'Registrar abonos hechos fuera de Bancos', group: PAY, packages: ['supervise'] },
  { id: 'ap.payment.void', label: 'Anular abonos hechos fuera de Bancos', group: PAY, packages: ['supervise'] },
  { id: 'ap.quedan.create', label: 'Emitir quedan', group: PAY, packages: ['capture'] },
  { id: 'ap.quedan.void', label: 'Anular quedan', group: PAY, packages: ['supervise'] },
  { id: 'ap.report.view', label: 'Ver reportes de cuentas por pagar', group: REPORTS, packages: ['reports'] },
  { id: 'ap.period.view', label: 'Consultar meses cerrados', group: PERIODS, packages: ['capture', 'reports'] },
  { id: 'ap.period.close', label: 'Cerrar mes de cuentas por pagar', group: PERIODS, packages: ['supervise'] },
  { id: 'ap.period.reopen', label: 'Reabrir mes de cuentas por pagar', group: PERIODS, packages: ['supervise'] },
]
