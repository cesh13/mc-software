'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  SALARY_PERMISSION, type Employee, type PayConcept, type PayDepartment, type PayPosition, type RunDetail, type RunSummary, type RunType,
} from '@accounting/shared'
import { apiFetch, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'

export const PAY_API = '/api/payroll'

// Every key starts with ['pay', empresaId]: one invalidation refreshes the module.
export function usePay<T>(path: string, params: Record<string, string | number | undefined> = {}, enabled = true) {
  const { empresa } = useEmpresa()
  return useQuery<T>({
    queryKey: ['pay', empresa.id, path, params],
    queryFn: () => apiFetch(`${PAY_API}${path}${qs(params)}`),
    enabled,
  })
}

const flag = (inactive: boolean) => ({ inactive: inactive ? 1 : undefined })
export const useEmployees = (inactive = false) => usePay<Employee[]>('/employees', flag(inactive))
export const useDepartments = (inactive = false) => usePay<PayDepartment[]>('/departments', flag(inactive))
export const usePositions = (inactive = false) => usePay<PayPosition[]>('/positions', flag(inactive))
export const useConcepts = (inactive = false) => usePay<PayConcept[]>('/concepts', flag(inactive))
export const useRuns = (type: RunType, year: string) => usePay<RunSummary[]>('/runs', { type, year })
export const useRun = (id: string) => usePay<RunDetail>(`/runs/${id}`)

export function usePayMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  const { empresa } = useEmpresa()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['pay', empresa.id] }) })
}

// Add, change, deactivate and reactivate of a catalog.
export function usePayCatalog(path: string, update: 'PATCH' | 'PUT' = 'PATCH') {
  const base = `${PAY_API}${path}`
  const save = usePayMutation((v: { id?: string; input: Record<string, unknown> }) =>
    v.id ? apiFetch(`${base}/${v.id}`, { method: update, json: v.input }) : apiFetch(base, { json: v.input }))
  const setActive = usePayMutation((v: { id: string; active: boolean }) =>
    apiFetch(`${base}/${v.id}/${v.active ? 'reactivate' : 'deactivate'}`, { method: 'POST' }))
  return { save, setActive }
}

export function useSeesSalaries(): boolean {
  return usePermissions().can(SALARY_PERMISSION)
}
