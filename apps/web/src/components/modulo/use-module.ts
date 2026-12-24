'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'

export const BANK_API = '/api/banking'
export const AP_API = '/api/accounts-payable'

type Params = Record<string, string | number | boolean | null | undefined>

// Data of a business module (Bancos, Cuentas por pagar…), kept per empresa.
export function useModuleQuery<T>(url: string, params: Params = {}, enabled = true) {
  const { empresa } = useEmpresa()
  return useQuery<T>({
    queryKey: ['modulo', empresa.id, url, params],
    queryFn: () => apiFetch(`${url}${qs(params)}`),
    enabled,
  })
}

// One operation can move several modules at once (a cheque pays a purchase and
// posts an entry), so everything on screen is refreshed.
export function useModuleMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries() })
}

// Whether another module is active in this empresa: some screens offer more with it.
export function useModuleEnabled(id: string): boolean {
  const { data } = useQuery<{ id: string; isEnabled: boolean }[]>({ queryKey: ['modules'], queryFn: () => apiFetch('/api/modules') })
  return !!data?.some((m) => m.id === id && m.isEnabled)
}
