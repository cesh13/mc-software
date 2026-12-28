import type { PermissionDef } from '@accounting/shared'

const ASSETS = 'Activo fijo: activos'
const CONFIG = 'Activo fijo: clasificaciones, áreas y responsables'
const RUNS = 'Activo fijo: depreciación'
const REPORTS = 'Activo fijo: reportes'

export const FA_PERMISSIONS: PermissionDef[] = [
  { id: 'fa.asset.view', label: 'Consultar activos', group: ASSETS, packages: ['capture', 'reports'] },
  { id: 'fa.asset.manage', label: 'Agregar y modificar activos', group: ASSETS, packages: ['capture'] },
  { id: 'fa.asset.retire', label: 'Retirar y reactivar activos', group: ASSETS, packages: ['supervise'] },
  { id: 'fa.config.view', label: 'Consultar clasificaciones, áreas y responsables', group: CONFIG, packages: ['capture', 'reports'] },
  { id: 'fa.config.manage', label: 'Mantener clasificaciones, áreas y responsables', group: CONFIG, packages: ['capture'] },
  { id: 'fa.run.view', label: 'Consultar depreciaciones', group: RUNS, packages: ['capture', 'reports'] },
  { id: 'fa.run.create', label: 'Generar la depreciación del mes', group: RUNS, packages: ['supervise'] },
  { id: 'fa.run.void', label: 'Anular la última depreciación', group: RUNS, packages: ['supervise'] },
  { id: 'fa.report.view', label: 'Ver reportes de activo fijo', group: REPORTS, packages: ['reports'] },
]
