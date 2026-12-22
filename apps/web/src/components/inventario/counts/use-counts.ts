'use client'

import { useQuery } from '@tanstack/react-query'
import type { CountInput, CountLinesInput, InvCount, InvCountSummary } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { INV_API, invKey, useInvMutation } from '../use-inventory'

const COUNTS = `${INV_API}/counts`

export function useCounts() {
  const { empresa } = useEmpresa()
  return useQuery<InvCountSummary[]>({ queryKey: invKey(empresa.id, 'counts'), queryFn: () => apiFetch(COUNTS) })
}

export function useCount(id: string) {
  const { empresa } = useEmpresa()
  // Always fresh: the stock it is compared with changes with every movement.
  return useQuery<InvCount>({ queryKey: invKey(empresa.id, 'count', id), queryFn: () => apiFetch(`${COUNTS}/${id}`), staleTime: 0 })
}

export const useCreateCount = () => useInvMutation((v: CountInput) => apiFetch<InvCount>(COUNTS, { json: v }))

export function useCountActions(id: string) {
  const save = useInvMutation((lines: CountLinesInput['lines']) =>
    apiFetch<InvCount>(`${COUNTS}/${id}/lines`, { method: 'PUT', json: { lines } }))
  const close = useInvMutation((how: 'approve' | 'discard') => apiFetch<InvCount>(`${COUNTS}/${id}/${how}`, { method: 'POST' }))
  return { save, close }
}
