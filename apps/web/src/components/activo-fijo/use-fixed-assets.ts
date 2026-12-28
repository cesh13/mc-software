'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FaAsset, FaCategory, FaCustodian, FaLocation, FaRun, FaRunSummary, FaSchedule } from '@accounting/shared'
import { apiFetch, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'

export const FA_API = '/api/fixed-assets'

// Every key starts with ['fa', empresaId] so one prefix invalidation refreshes lists and reports.
export const faKey = (empresaId: string, ...rest: unknown[]) => ['fa', empresaId, ...rest] as const

export type FaCatalog = 'categories' | 'locations' | 'custodians'
type CatalogRow = { categories: FaCategory; locations: FaLocation; custodians: FaCustodian }

function useFa<T>(key: unknown[], path: string, enabled = true) {
  const { empresa } = useEmpresa()
  return useQuery<T>({ queryKey: faKey(empresa.id, ...key), queryFn: () => apiFetch(`${FA_API}${path}`), enabled })
}

export const useFaCatalog = <C extends FaCatalog>(catalog: C, inactive = false) =>
  useFa<CatalogRow[C][]>([catalog, inactive], `/${catalog}${qs({ inactive: inactive ? 1 : undefined })}`)

export const useAssets = (filter: { q?: string; categoryId?: string; inactive?: string }) =>
  useFa<FaAsset[]>(['assets', filter], `/assets${qs(filter)}`)
export const useAsset = (id: string | null) => useFa<FaAsset>(['asset', id], `/assets/${id}`, !!id)
export const useSchedule = (id: string) => useFa<FaSchedule>(['schedule', id], `/assets/${id}/schedule`)
export const useRuns = () => useFa<FaRunSummary[]>(['runs'], '/runs')
export const useRun = (id: string) => useFa<FaRun>(['run', id], `/runs/${id}`)
export const useFaReport = <T,>(path: string, params: Record<string, string | undefined>, enabled = true) =>
  useFa<T>(['report', path, params], `/reports/${path}${qs(params)}`, enabled)

// Refreshes every fixed-asset query, and the ledger ones: runs create and void entries.
export function useFaMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  const { empresa } = useEmpresa()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['fa', empresa.id] }), qc.invalidateQueries({ queryKey: ['gl'] }),
    ]),
  })
}

export function useFaCatalogMutations(catalog: FaCatalog) {
  const base = `${FA_API}/${catalog}`
  const save = useFaMutation((v: { id?: string; input: Record<string, unknown> }) =>
    v.id ? apiFetch(`${base}/${v.id}`, { method: 'PATCH', json: v.input }) : apiFetch(base, { json: v.input }))
  const setActive = useFaMutation((v: { id: string; active: boolean }) =>
    apiFetch(`${base}/${v.id}/${v.active ? 'reactivate' : 'deactivate'}`, { method: 'POST' }))
  return { save, setActive }
}
