// Spanish names for the importers' counters; unknown keys are shown as they come.
export const COUNT_LABELS: Record<string, string> = {
  core_empresas: 'Empresas', coa_accounts: 'Cuentas', coa_budget_groups: 'Agrupaciones de presupuesto',
  gl_cost_centers: 'Centros de costo', gl_entry_types: 'Tipos de partida', gl_journal_entries: 'Partidas',
  gl_journal_lines: 'Líneas de partida', gl_fiscal_years: 'Años fiscales', core_periods: 'Meses',
  gl_budgets: 'Presupuestos', empresa_creada: 'Empresa creada (1 = sí)',
  filas_leidas: 'Filas leídas', ya_importadas: 'Filas ya importadas', partiesCreated: 'Terceros creados',
  partiesUpdated: 'Terceros actualizados', customers: 'Clientes', suppliers: 'Proveedores', bothRoles: 'Cliente y proveedor',
  persons: 'Personas naturales', companies: 'Empresas (personas jurídicas)', inactive: 'Inactivos',
  withoutTaxId: 'Sin NRC, NIT ni DUI', codesGeneratedNoLegacyCode: 'Código generado (sin código anterior)',
  codesGeneratedCodeTaken: 'Código generado (código anterior ocupado)', uniones: 'Filas unidas en un tercero',
  fa_categories: 'Clasificaciones de activos', fa_locations: 'Áreas de activos', fa_custodians: 'Responsables de activos',
  fa_assets: 'Activos', fa_depreciation_runs: 'Meses depreciados', fa_depreciation_lines: 'Cuotas de depreciación',
  partidas_enlazadas: 'Partidas enlazadas',
  inv_warehouses: 'Bodegas', inv_groups: 'Grupos de productos', inv_items: 'Productos', inv_movement_types: 'Tipos de movimiento',
  inv_documents: 'Documentos de inventario', inv_movements: 'Movimientos de inventario', meses_cerrados: 'Meses de inventario cerrados',
  productos_existentes: 'Productos que ya existían', documentos_ya_importados: 'Documentos ya importados',
}
export const countLabel = (key: string) => COUNT_LABELS[key] ?? key
