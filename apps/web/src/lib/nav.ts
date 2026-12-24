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
    title: 'Facturación',
    moduleId: 'sales',
    links: [
      { label: 'Facturas y notas', path: '/ventas/documentos', permission: 'sal.document.view' },
      { label: 'Productos y precios', path: '/ventas/productos', permission: 'sal.config.view' },
      { label: 'Listas de precios', path: '/ventas/listas-precios', permission: 'sal.config.view' },
      { label: 'Reporte de ventas', path: '/ventas/reportes', permission: 'sal.report.view' },
      { label: 'Series', path: '/ventas/series', permission: 'sal.config.view' },
      { label: 'Cierre de mes', path: '/ventas/cierre', permission: 'sal.document.view' },
      { label: 'Configuración', path: '/ventas/configuracion', permission: 'sal.config.manage' },
    ],
  },
  {
    title: 'Factura electrónica',
    moduleId: 'dte',
    links: [
      { label: 'Documentos electrónicos', path: '/dte/documentos', permission: 'dte.document.view' },
      { label: 'Establecimientos', path: '/dte/establecimientos', permission: 'dte.settings.view' },
      { label: 'Configuración', path: '/dte/configuracion', permission: 'dte.settings.view' },
    ],
  },
  {
    title: 'Cuentas por cobrar',
    moduleId: 'accounts-receivable',
    links: [
      { label: 'Recibos de cobro', path: '/cobros/recibos', permission: 'ar.receipt.view' },
      { label: 'Documentos por cobrar', path: '/cobros/documentos', permission: 'ar.document.view' },
      { label: 'Remesas al banco', path: '/cobros/remesas', permission: 'ar.receipt.view' },
      { label: 'Crédito de clientes', path: '/cobros/clientes', permission: 'ar.terms.view' },
      { label: 'Vendedores y cobradores', path: '/cobros/vendedores', permission: 'ar.terms.view' },
      { label: 'Cierre de mes', path: '/cobros/cierre', permission: 'ar.receipt.view' },
      { label: 'Configuración', path: '/cobros/configuracion', permission: 'ar.terms.manage' },
    ],
  },
  {
    title: 'Reportes de cobros',
    moduleId: 'accounts-receivable',
    links: [
      { label: 'Estado de cuenta', path: '/cobros/reportes/estado-cuenta', permission: 'ar.report.view' },
      { label: 'Antigüedad de saldos', path: '/cobros/reportes/antiguedad', permission: 'ar.report.view' },
      { label: 'Vencidos y por vencer', path: '/cobros/reportes/vencimientos', permission: 'ar.report.view' },
      { label: 'Cobros en efectivo', path: '/cobros/reportes/efectivo', permission: 'ar.report.view' },
    ],
  },
  {
    title: 'Activo fijo',
    moduleId: 'fixed-assets',
    links: [
      { label: 'Activos', path: '/activo-fijo/activos', permission: 'fa.asset.view' },
      { label: 'Depreciación mensual', path: '/activo-fijo/depreciacion', permission: 'fa.run.view' },
      { label: 'Clasificaciones', path: '/activo-fijo/clasificaciones', permission: 'fa.config.view' },
      { label: 'Áreas o ubicaciones', path: '/activo-fijo/areas', permission: 'fa.config.view' },
      { label: 'Responsables', path: '/activo-fijo/responsables', permission: 'fa.config.view' },
      { label: 'Configuración', path: '/activo-fijo/configuracion', permission: 'fa.config.view' },
    ],
  },
  {
    title: 'Reportes de activo fijo',
    moduleId: 'fixed-assets',
    links: [
      { label: 'Listado de activos', path: '/activo-fijo/reportes/listado', permission: 'fa.report.view' },
      { label: 'Cuadro de activo fijo', path: '/activo-fijo/reportes/cuadro', permission: 'fa.report.view' },
      { label: 'Depreciaciones', path: '/activo-fijo/reportes/depreciaciones', permission: 'fa.report.view' },
      { label: 'Conciliación con contabilidad', path: '/activo-fijo/reportes/conciliacion', permission: 'fa.report.view' },
    ],
  },
  {
    title: 'IVA',
    moduleId: 'tax',
    links: [
      { label: 'Ventas crédito fiscal', path: '/iva/ventas-contribuyentes', permission: 'tax.entry.view' },
      { label: 'Ventas consumidor final', path: '/iva/consumidor-final', permission: 'tax.entry.view' },
      { label: 'Compras', path: '/iva/compras', permission: 'tax.entry.view' },
      { label: 'Compras a excluidos', path: '/iva/excluidos', permission: 'tax.entry.view' },
      { label: 'Renta retenida', path: '/iva/renta', permission: 'tax.entry.view' },
      { label: 'Clasificar compras', path: '/iva/clasificar', permission: 'tax.entry.view' },
      { label: 'Subir documentos', path: '/iva/subir', permission: 'tax.entry.create' },
      { label: 'Cambiar No. de registro', path: '/iva/cambiar-registro', permission: 'tax.entry.reassign' },
      { label: 'Cierre de mes', path: '/iva/cierre', permission: 'tax.period.view' },
      { label: 'Configuración', path: '/iva/configuracion', permission: 'tax.entry.view' },
    ],
  },
  {
    title: 'Libros y archivos de IVA',
    moduleId: 'tax',
    links: [
      { label: 'Libro de compras', path: '/iva/reportes/libro-compras', permission: 'tax.book.view' },
      { label: 'Libro de contribuyentes', path: '/iva/reportes/libro-contribuyentes', permission: 'tax.book.view' },
      { label: 'Libro de consumidor final', path: '/iva/reportes/libro-consumidor-final', permission: 'tax.book.view' },
      { label: 'Resumen del mes', path: '/iva/reportes/resumen', permission: 'tax.book.view' },
      { label: 'Renta por año', path: '/iva/reportes/renta-anual', permission: 'tax.book.view' },
      { label: 'Archivos para Hacienda', path: '/iva/reportes/archivos', permission: 'tax.annex.view' },
    ],
  },
  {
    title: 'Planilla',
    moduleId: 'payroll',
    links: [
      { label: 'Planillas', path: '/planilla/planillas', permission: 'pay.run.view' },
      { label: 'Aguinaldo', path: '/planilla/aguinaldo', permission: 'pay.run.view' },
      { label: 'Liquidaciones', path: '/planilla/liquidaciones', permission: 'pay.run.view' },
      { label: 'Empleados', path: '/planilla/empleados', permission: 'pay.employee.view' },
      { label: 'Descuentos y préstamos', path: '/planilla/descuentos', permission: 'pay.recurring.view' },
      { label: 'Ausencias e incapacidades', path: '/planilla/ausencias', permission: 'pay.employee.view' },
      { label: 'Vacaciones', path: '/planilla/vacaciones', permission: 'pay.employee.view' },
      { label: 'Descuentos de ley', path: '/planilla/reportes/descuentos-ley', permission: 'pay.report.view' },
      { label: 'Archivos ISSS, AFP y renta', path: '/planilla/archivos', permission: 'pay.export.run' },
    ],
  },
  {
    title: 'Configuración de planilla',
    moduleId: 'payroll',
    links: [
      { label: 'Parámetros de ley', path: '/planilla/parametros', permission: 'pay.config.view' },
      { label: 'Ingresos y descuentos', path: '/planilla/conceptos', permission: 'pay.config.view' },
      { label: 'Departamentos', path: '/planilla/departamentos', permission: 'pay.config.view' },
      { label: 'Puestos', path: '/planilla/puestos', permission: 'pay.config.view' },
      { label: 'Cuentas contables', path: '/planilla/cuentas', permission: 'pay.config.view' },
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
