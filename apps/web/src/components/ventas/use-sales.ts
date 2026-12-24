'use client'

import type { DteState, Salesperson, SaleItem, SaleSeries, SaleType, Warehouse } from '@accounting/shared'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'

export const SALES = '/api/sales'
export const AR = '/api/accounts-receivable'
export const DTE = '/api/dte'

const CATALOG = { staleTime: 60_000 }
export const useSeries = (types?: SaleType[]) => {
  const list = useApi<SaleSeries[]>(`${SALES}/series`, {}, CATALOG)
  return { ...list, data: types ? list.data?.filter((s) => types.includes(s.type)) : list.data }
}
export const useSaleItems = () => useApi<SaleItem[]>(`${SALES}/items`, {}, CATALOG)
export const useWarehouses = () => useApi<Warehouse[]>('/api/inventory/warehouses', {}, CATALOG)
// Salespeople belong to Cuentas por cobrar: empty when the user cannot see it or it is off.
export function useSalespeople(inactive = false) {
  const { can } = usePermissions()
  return useApi<Salesperson[]>(`${AR}/salespeople`, { inactive: inactive ? 1 : undefined }, { ...CATALOG, enabled: can('ar.terms.view') })
}
export type CatalogRow = { code: string; name: string; parent?: string }
export const useMhCatalog = (name: string, enabled = true) => useApi<CatalogRow[]>(`/api/mh-catalogs/${name}`, {}, { staleTime: Infinity, enabled })

export const DTE_TONE: Record<DteState, string> = {
  pendiente: 'bg-amber-100 text-amber-900', firmado: 'bg-amber-100 text-amber-900', enviado: 'bg-amber-100 text-amber-900',
  aceptado: 'bg-green-100 text-green-900', rechazado: 'bg-red-100 text-red-900', contingencia: 'bg-amber-100 text-amber-900',
  invalidacion_pendiente: 'bg-amber-100 text-amber-900', invalidado: 'bg-gray-200 text-gray-700', descartado: 'bg-gray-200 text-gray-700',
}
