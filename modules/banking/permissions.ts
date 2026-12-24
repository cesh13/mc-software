import type { PermissionDef } from '@accounting/shared'

const CONFIG = 'Bancos: cuentas y tipos'
const DOCS = 'Bancos: documentos'
const REC = 'Bancos: conciliación'
const REPORTS = 'Bancos: reportes'
const PERIODS = 'Bancos: cierre de mes'

export const BNK_PERMISSIONS: PermissionDef[] = [
  { id: 'bnk.config.view', label: 'Consultar bancos, cuentas y tipos de movimiento', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'bnk.config.manage', label: 'Mantener bancos, cuentas y tipos de movimiento', group: CONFIG, packages: ['supervise'] },
  { id: 'bnk.document.view', label: 'Consultar cheques, remesas, notas y transferencias', group: DOCS, packages: ['capture', 'reports'] },
  { id: 'bnk.document.create', label: 'Emitir documentos', group: DOCS, packages: ['capture'] },
  { id: 'bnk.document.edit', label: 'Modificar documentos', group: DOCS, packages: ['capture'] },
  { id: 'bnk.document.link', label: 'Registrar movimientos que ya están en contabilidad', group: DOCS, packages: ['capture'] },
  { id: 'bnk.document.renumber', label: 'Cambiar el número de un documento', group: DOCS, packages: ['supervise'] },
  { id: 'bnk.document.void', label: 'Anular documentos', group: DOCS, packages: ['supervise'] },
  { id: 'bnk.reconciliation.view', label: 'Consultar conciliaciones', group: REC, packages: ['capture', 'reports'] },
  { id: 'bnk.reconciliation.edit', label: 'Preparar conciliaciones', group: REC, packages: ['capture'] },
  { id: 'bnk.reconciliation.close', label: 'Cerrar y reabrir conciliaciones', group: REC, packages: ['supervise'] },
  { id: 'bnk.report.view', label: 'Ver reportes de bancos', group: REPORTS, packages: ['reports'] },
  { id: 'bnk.period.view', label: 'Consultar meses cerrados', group: PERIODS, packages: ['capture', 'reports'] },
  { id: 'bnk.period.close', label: 'Cerrar mes de bancos', group: PERIODS, packages: ['supervise'] },
  { id: 'bnk.period.reopen', label: 'Reabrir mes de bancos', group: PERIODS, packages: ['supervise'] },
]
