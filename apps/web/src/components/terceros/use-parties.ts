'use client'

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Party, PartyList, PartyListQuery } from '@accounting/shared'
import { apiFetch, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'

const PARTIES_API = '/api/parties/parties'

const partiesQuery = (empresaId: string, filter: PartyListQuery) => ({
  queryKey: ['pty', empresaId, filter] as const,
  queryFn: () => apiFetch<PartyList>(`${PARTIES_API}${qs(filter as Record<string, string | number | undefined>)}`),
})

// The search runs on the server; the previous rows stay visible while typing.
export function useParties(filter: PartyListQuery, enabled = true) {
  const { empresa } = useEmpresa()
  return useQuery({ ...partiesQuery(empresa.id, filter), placeholderData: keepPreviousData, enabled })
}

// One-off search, for a picker that must resolve a typed code before the list arrives.
export function usePartySearch() {
  const qc = useQueryClient()
  const { empresa } = useEmpresa()
  return (filter: PartyListQuery) => qc.fetchQuery(partiesQuery(empresa.id, filter))
}

export function usePartyMutations() {
  const qc = useQueryClient()
  const { empresa } = useEmpresa()
  // Inventory documents show the party's name.
  const onSuccess = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['pty', empresa.id] }),
    qc.invalidateQueries({ queryKey: ['inv', empresa.id] }),
  ])
  const save = useMutation({
    mutationFn: (v: { id?: string; input: Record<string, unknown> }) =>
      v.id
        ? apiFetch<Party>(`${PARTIES_API}/${v.id}`, { method: 'PATCH', json: v.input })
        : apiFetch<Party>(PARTIES_API, { json: v.input }),
    onSuccess,
  })
  const setActive = useMutation({
    mutationFn: (v: { id: string; active: boolean }) =>
      apiFetch<Party>(`${PARTIES_API}/${v.id}/${v.active ? 'reactivate' : 'deactivate'}`, { method: 'POST' }),
    onSuccess,
  })
  return { save, setActive }
}
