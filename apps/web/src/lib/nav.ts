export type NavLink = { label: string; path: string; permission?: string }
export type NavGroup = { title: string; moduleId?: string; links: NavLink[] }

// Sidebar menu. Mirrors the legacy CONTAC menu order where it applies.
// `permission` is the fine permission that opens the screen.
export const NAV: NavGroup[] = [
  {
    title: 'Contabilidad',
    moduleId: 'general-ledger',
    links: [
      { label: 'Elaboración de partidas', path: '/contabilidad/partidas', permission: 'gl.entry.view' },
      { label: 'Consultar montos', path: '/contabilidad/consultar-montos', permission: 'gl.entry.view' },
      { label: 'Catálogo de cuentas', path: '/contabilidad/catalogo', permission: 'coa.account.view' },
      { label: 'Tipos de partida', path: '/contabilidad/tipos-partida', permission: 'gl.entry_type.view' },
      { label: 'Centros de costo', path: '/contabilidad/centros-costo', permission: 'gl.cost_center.view' },
      { label: 'Presupuesto', path: '/contabilidad/presupuesto', permission: 'gl.budget.view' },
      { label: 'Importar', path: '/contabilidad/importar', permission: 'gl.entry.import' },
      { label: 'Cierre de mes', path: '/contabilidad/periodos', permission: 'gl.period.view' },
      { label: 'Cierre anual', path: '/contabilidad/cierre-anual', permission: 'gl.annual_close.run' },
    ],
  },
  {
    title: 'Reportes contables',
    moduleId: 'general-ledger',
    links: [
      { label: 'Balance de comprobación', path: '/contabilidad/reportes/balance-comprobacion', permission: 'gl.report.view' },
      { label: 'Libro mayor', path: '/contabilidad/reportes/mayor', permission: 'gl.report.view' },
      { label: 'Libro diario', path: '/contabilidad/reportes/diario', permission: 'gl.report.view' },
      { label: 'Balance general', path: '/contabilidad/reportes/balance-general', permission: 'gl.report.view' },
      { label: 'Estado de resultados', path: '/contabilidad/reportes/estado-resultados', permission: 'gl.report.view' },
      { label: 'Formatos de resultados', path: '/contabilidad/reportes/formatos-resultados', permission: 'gl.report.view' },
      { label: 'Balances comparativos', path: '/contabilidad/reportes/comparativos', permission: 'gl.report.view' },
      { label: 'Saldos por centro de costo', path: '/contabilidad/reportes/saldos-centro-costo', permission: 'gl.report.view' },
      { label: 'Presupuesto contra real', path: '/contabilidad/reportes/presupuesto', permission: 'gl.report.view' },
      { label: 'Partidas descuadradas', path: '/contabilidad/reportes/descuadradas', permission: 'gl.report.view' },
      { label: 'Revisión del catálogo', path: '/contabilidad/reportes/revision-catalogo', permission: 'coa.integrity.view' },
    ],
  },
  {
    title: 'Terceros',
    moduleId: 'parties',
    links: [{ label: 'Clientes y proveedores', path: '/terceros', permission: 'pty.party.view' }],
  },
  {
    title: 'Bancos',
    moduleId: 'banking',
    links: [
      { label: 'Emisión de documentos', path: '/bancos/documentos', permission: 'bnk.document.view' },
      { label: 'Conciliación bancaria', path: '/bancos/conciliacion', permission: 'bnk.reconciliation.view' },
      { label: 'Movimientos sin documento', path: '/bancos/sin-documento', permission: 'bnk.report.view' },
      { label: 'Cuentas bancarias', path: '/bancos/cuentas', permission: 'bnk.config.view' },
      { label: 'Bancos', path: '/bancos/bancos', permission: 'bnk.config.view' },
      { label: 'Tipos de movimiento bancario', path: '/bancos/tipos-movimiento', permission: 'bnk.config.view' },
      { label: 'Cierre de mes', path: '/bancos/cierre', permission: 'bnk.period.view' },
      { label: 'Configuración', path: '/bancos/configuracion', permission: 'bnk.config.view' },
    ],
  },
  {
    title: 'Reportes de bancos',
    moduleId: 'banking',
    links: [
      { label: 'Saldos en bancos', path: '/bancos/reportes/saldos', permission: 'bnk.report.view' },
      { label: 'Libro auxiliar', path: '/bancos/reportes/libro-auxiliar', permission: 'bnk.report.view' },
      { label: 'Disponibilidad', path: '/bancos/reportes/disponibilidad', permission: 'bnk.report.view' },
      { label: 'Cheques emitidos', path: '/bancos/reportes/cheques', permission: 'bnk.document.view' },
      { label: 'Flujo de efectivo', path: '/bancos/reportes/flujo', permission: 'bnk.report.view' },
    ],
  },
  {
    title: 'Cuentas por pagar',
    moduleId: 'accounts-payable',
    links: [
      { label: 'Comprobantes de compra', path: '/cuentas-por-pagar/documentos', permission: 'ap.document.view' },
      { label: 'Generar provisión', path: '/cuentas-por-pagar/provision', permission: 'ap.document.view' },
      { label: 'Quedan', path: '/cuentas-por-pagar/quedan', permission: 'ap.document.view' },
      { label: 'Abonos sin Bancos', path: '/cuentas-por-pagar/abonos', permission: 'ap.payment.create' },
      { label: 'Condiciones de proveedores', path: '/cuentas-por-pagar/proveedores', permission: 'ap.document.view' },
      { label: 'Tipos de comprobante', path: '/cuentas-por-pagar/tipos-comprobante', permission: 'ap.config.view' },
      { label: 'Cierre de mes', path: '/cuentas-por-pagar/cierre', permission: 'ap.period.view' },
      { label: 'Configuración', path: '/cuentas-por-pagar/configuracion', permission: 'ap.config.view' },
    ],
  },
  {
    title: 'Reportes de cuentas por pagar',
    moduleId: 'accounts-payable',
    links: [
      { label: 'Antigüedad de saldos', path: '/cuentas-por-pagar/reportes/antiguedad', permission: 'ap.report.view' },
      { label: 'Estado de cuenta', path: '/cuentas-por-pagar/reportes/estado-cuenta', permission: 'ap.report.view' },
      { label: 'Programación de pagos', path: '/cuentas-por-pagar/reportes/programacion', permission: 'ap.report.view' },
      { label: 'Comparar con contabilidad', path: '/cuentas-por-pagar/reportes/saldos-contables', permission: 'ap.report.view' },
    ],
  },
  {
    title: 'Inventario',
    moduleId: 'inventory',
    links: [
      { label: 'Movimientos', path: '/inventario/movimientos', permission: 'inv.document.view' },
      { label: 'Toma física', path: '/inventario/toma-fisica', permission: 'inv.count.view' },
      { label: 'Productos', path: '/inventario/productos', permission: 'inv.item.view' },
      { label: 'Bodegas', path: '/inventario/bodegas', permission: 'inv.config.view' },
      { label: 'Grupos', path: '/inventario/grupos', permission: 'inv.config.view' },
      { label: 'Tipos de movimiento', path: '/inventario/tipos-movimiento', permission: 'inv.config.view' },
      { label: 'Cierre de mes', path: '/inventario/cierre', permission: 'inv.period.view' },
      { label: 'Importar', path: '/inventario/importar', permission: 'inv.import.run' },
      { label: 'Configuración', path: '/inventario/configuracion', permission: 'inv.config.view' },
    ],
  },
  {
    title: 'Reportes de inventario',
    moduleId: 'inventory',
    links: [
      { label: 'Existencias', path: '/inventario/reportes/existencias', permission: 'inv.report.view' },
      { label: 'Kárdex', path: '/inventario/reportes/kardex', permission: 'inv.report.view' },
      { label: 'Kárdex resumido', path: '/inventario/reportes/kardex-resumido', permission: 'inv.report.view' },
      { label: 'Advertencias de existencia', path: '/inventario/reportes/advertencias', permission: 'inv.report.view' },
      { label: 'Vencimientos por lote', path: '/inventario/reportes/vencimientos', permission: 'inv.report.view' },
      { label: 'Valorización', path: '/inventario/reportes/valorizacion', permission: 'inv.cost.view' },
    ],
  },
  {
    title: 'Administración',
    links: [
      { label: 'Empresas', path: '/empresas', permission: 'core.empresas.manage' },
      { label: 'Usuarios', path: '/usuarios', permission: 'core.users.manage' },
      { label: 'Configuración', path: '/settings', permission: 'core.settings.manage' },
      { label: 'Bitácora', path: '/bitacora', permission: 'core.audit.view' },
      { label: 'Respaldos', path: '/respaldos', permission: 'core.backup.manage' },
      { label: 'Migración', path: '/migracion', permission: 'core.migration.run' },
    ],
  },
]

// Permission needed to open a path; undefined when the path is not a menu entry.
export function permissionForPath(pathname: string): string | undefined {
  return linkForPath(pathname)?.permission
}

export function linkForPath(pathname: string): NavLink | undefined {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return NAV.flatMap((g) => g.links).find((l) => l.path === path)
}
