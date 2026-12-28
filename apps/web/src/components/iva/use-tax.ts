'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TaxBook, TaxEntry, TaxRates } from '@accounting/shared'
import { apiFetch, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'

export const TAX_API = '/api/tax'

// Every key starts with ['tax', empresaId]: one invalidation refreshes books and annexes.
export function useTaxQuery<T>(path: string, params: Record<string, string | undefined> = {}, enabled = true) {
  const { empresa } = useEmpresa()
  return useQuery<T>({
    queryKey: ['tax', empresa.id, path, params],
    queryFn: () => apiFetch(`${TAX_API}${path}${qs(params)}`),
    enabled,
  })
}

export function useTaxMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  const { empresa } = useEmpresa()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['tax', empresa.id] }) })
}

export const useEntries = (book: TaxBook, period: string, voided: boolean) =>
  useTaxQuery<TaxEntry[]>('/entries', { book, period, voided: String(voided) })

export type Suggestion = {
  rates: TaxRates
  partyIsLarge: boolean
  classification: { operationType: string | null; costClass: string | null; sector: string | null; costType: string | null } | null
}
export const useSuggestion = (date: string, partyId: string | undefined) =>
  useTaxQuery<Suggestion>('/entries/suggest', { date, partyId }, !!date)

type SettingRow = { key: string; value: unknown }
export function useTaxSettings() {
  const { empresa } = useEmpresa()
  const query = useQuery<SettingRow[]>({
    queryKey: ['tax', empresa.id, 'settings'], queryFn: () => apiFetch('/api/empresa-settings?namespace=tax'),
  })
  return { ...query, value: <T,>(key: string) => query.data?.find((s) => s.key === key)?.value as T | undefined }
}
