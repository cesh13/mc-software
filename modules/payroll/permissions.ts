import type { PermissionDef } from '@accounting/shared'

// Fine permissions of this module (docs/sistema/fase-0.md F1). Amounts need, on top
// of these, the platform permission core.salaries.view, which no package grants.
const EMP = 'Planilla: empleados'
const RUN = 'Planilla: planillas, aguinaldo y liquidaciones'
const CONFIG = 'Planilla: configuración'
const REPORTS = 'Planilla: reportes y archivos'

export const PAY_PERMISSIONS: PermissionDef[] = [
  { id: 'pay.employee.view', label: 'Consultar empleados, ausencias y vacaciones', group: EMP, packages: ['capture', 'reports'] },
  { id: 'pay.employee.manage', label: 'Agregar y modificar empleados, ausencias y vacaciones', group: EMP, packages: ['capture'] },
  { id: 'pay.employee.deactivate', label: 'Desactivar y reactivar empleados', group: EMP, packages: ['supervise'] },
  { id: 'pay.salary.manage', label: 'Cambiar sueldos y rentas de otros empleos (requiere ver sueldos)', group: EMP, packages: ['supervise'] },
  { id: 'pay.recurring.view', label: 'Consultar descuentos, préstamos e ingresos fijos', group: EMP, packages: ['capture', 'reports'] },
  { id: 'pay.recurring.manage', label: 'Mantener descuentos, préstamos e ingresos fijos', group: EMP, packages: ['capture'] },
  { id: 'pay.run.view', label: 'Consultar planillas', group: RUN, packages: ['capture', 'reports'] },
  { id: 'pay.run.capture', label: 'Generar, digitar novedades y calcular planillas', group: RUN, packages: ['capture'] },
  { id: 'pay.run.close', label: 'Cerrar planillas', group: RUN, packages: ['supervise'] },
  { id: 'pay.run.reopen', label: 'Reabrir planillas cerradas', group: RUN, packages: ['supervise'] },
  { id: 'pay.run.void', label: 'Anular planillas', group: RUN, packages: ['supervise'] },
  { id: 'pay.run.post', label: 'Generar la partida contable', group: RUN, packages: ['supervise'] },
  { id: 'pay.config.view', label: 'Consultar parámetros, conceptos y catálogos', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'pay.config.manage', label: 'Cambiar parámetros de ley, conceptos y cuentas', group: CONFIG, packages: ['supervise'] },
  { id: 'pay.report.view', label: 'Ver reportes de planilla (requiere ver sueldos)', group: REPORTS, packages: ['reports'] },
  { id: 'pay.export.run', label: 'Generar archivos de ISSS, AFP, renta y banco (requiere ver sueldos)', group: REPORTS, packages: ['supervise'] },
]
