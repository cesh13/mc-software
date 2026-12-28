'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, qs } from './api'
import { useEmpresa } from './empresa'

type Params = Record<string, string | number | undefined>

// GET of a module of the active empresa.
export function useApi<T>(path: string, params: Params = {}, opts: { enabled?: boolean; staleTime?: number; refetchInterval?: number | false } = {}) {
  const { empresa } = useEmpresa()
  return useQuery<T>({ queryKey: ['api', empresa.id, path, params], queryFn: () => apiFetch(`${path}${qs(params)}`), ...opts })
}

// A sale changes stock, receivables, VAT and the ledger: after saving, everything
// cached of the empresa is asked again.
export function useApiMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  const { empresa } = useEmpresa()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ predicate: (q) => q.queryKey.includes(empresa.id) }) })
}

// Create, modify and (de)activate for the small catalogs (SetupScreen).
export function useCatalogApi(path: string) {
  const save = useApiMutation((v: { id?: string; input: unknown }) =>
    apiFetch<{ id: string }>(v.id ? `${path}/${v.id}` : path, v.id ? { method: 'PATCH', json: v.input } : { json: v.input }))
  const setActive = useApiMutation((v: { id: string; active: boolean }) =>
    apiFetch(`${path}/${v.id}/${v.active ? 'reactivate' : 'deactivate'}`, { method: 'POST' }))
  return { save, setActive }
}
