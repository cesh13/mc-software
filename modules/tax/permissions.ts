import type { PermissionDef } from '@accounting/shared'

// Fine permissions of this module (docs/sistema/fase-0.md F1).
const ENTRIES = 'IVA: libros'
const REPORTS = 'IVA: reportes y anexos'
const PERIODS = 'IVA: cierre de mes'

export const TAX_PERMISSIONS: PermissionDef[] = [
  { id: 'tax.entry.view', label: 'Consultar documentos de los libros', group: ENTRIES, packages: ['capture', 'reports'] },
  { id: 'tax.entry.create', label: 'Registrar documentos y leer archivos', group: ENTRIES, packages: ['capture'] },
  { id: 'tax.entry.update', label: 'Modificar y clasificar documentos', group: ENTRIES, packages: ['capture'] },
  { id: 'tax.entry.void', label: 'Anular documentos de los libros', group: ENTRIES, packages: ['supervise'] },
  { id: 'tax.entry.late', label: 'Registrar compras con más de tres meses', group: ENTRIES, packages: ['supervise'] },
  { id: 'tax.entry.reassign', label: 'Cambiar NRC o NIT en documentos registrados', group: ENTRIES, packages: ['supervise'] },
  { id: 'tax.income_code.manage', label: 'Mantener códigos de ingreso de renta', group: ENTRIES, packages: ['supervise'] },
  { id: 'tax.book.view', label: 'Ver libros, renta retenida y resumen del mes', group: REPORTS, packages: ['reports'] },
  { id: 'tax.annex.view', label: 'Revisar anexos para Hacienda', group: REPORTS, packages: ['reports'] },
  { id: 'tax.annex.export', label: 'Generar archivos para Hacienda', group: REPORTS, packages: ['reports'] },
  { id: 'tax.period.view', label: 'Consultar meses cerrados', group: PERIODS, packages: ['capture', 'reports'] },
  { id: 'tax.period.close', label: 'Cerrar mes de IVA', group: PERIODS, packages: ['supervise'] },
  { id: 'tax.period.file', label: 'Marcar mes como presentado', group: PERIODS, packages: ['supervise'] },
  { id: 'tax.period.reopen', label: 'Reabrir mes de IVA', group: PERIODS, packages: ['supervise'] },
]
