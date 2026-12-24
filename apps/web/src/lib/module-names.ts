// What each module is called and does, in the user's words. A module without an entry
// here shows the name of its manifest.
const MODULES: Record<string, { name: string; does: string }> = {
  'chart-of-accounts': { name: 'Catálogo de cuentas', does: 'Las cuentas contables de cada empresa.' },
  'general-ledger': { name: 'Contabilidad', does: 'Partidas, cierres y reportes contables.' },
  parties: { name: 'Clientes y proveedores', does: 'Una sola lista para todos los módulos.' },
  inventory: { name: 'Inventario', does: 'Productos, bodegas, movimientos, toma física y kárdex.' },
  sales: { name: 'Facturación', does: 'Créditos fiscales, facturas, exportaciones, notas y precios.' },
  dte: { name: 'Factura electrónica', does: 'Envío a Hacienda, invalidación y contingencia.' },
  banking: { name: 'Bancos', does: 'Cheques, remesas, transferencias y conciliación de las cuentas bancarias.' },
  tax: { name: 'IVA', does: 'Libros de compras y ventas, renta retenida y archivos para Hacienda.' },
  'accounts-payable': { name: 'Cuentas por pagar', does: 'Lo que la empresa debe a sus proveedores.' },
  'accounts-receivable': { name: 'Cuentas por cobrar', does: 'Lo que los clientes deben a la empresa.' },
  'fixed-assets': { name: 'Activo fijo', does: 'Bienes de la empresa y su depreciación.' },
  payroll: { name: 'Planilla', does: 'Empleados, planillas, aguinaldo, vacaciones y liquidaciones.' },
  reports: { name: 'Reportes', does: 'Reportes generales.' },
}

export const moduleName = (m: { id: string; name: string }): string => MODULES[m.id]?.name ?? m.name
export const moduleDoes = (id: string): string => MODULES[id]?.does ?? ''
