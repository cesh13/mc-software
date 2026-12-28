'use client'

import { useApi } from './use-api'

// Hacienda's code lists. `parent`: department of a municipality or district.
export type CatalogRow = { code: string; name: string; parent?: string }
export const useMhCatalog = (name: string, enabled = true) => useApi<CatalogRow[]>(`/api/mh-catalogs/${name}`, {}, { staleTime: Infinity, enabled })
