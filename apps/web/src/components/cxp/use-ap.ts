'use client'

import type { ApDocumentSummary, ApDocumentType, Supplier } from '@accounting/shared'
import { AP_API, useModuleQuery } from '@/components/modulo/use-module'

export const AP_DOCS = `${AP_API}/documents`
export const useDocumentTypes = (inactive = false) => useModuleQuery<ApDocumentType[]>(`${AP_API}/document-types`, { inactive })
export const useSuppliers = () => useModuleQuery<Supplier[]>(`${AP_API}/suppliers`)
// Live documents of a supplier that still have a balance.
export const useOpenDocuments = (partyId: string | undefined) =>
  useModuleQuery<ApDocumentSummary[]>(AP_DOCS, { partyId, view: 'open' }, !!partyId)
