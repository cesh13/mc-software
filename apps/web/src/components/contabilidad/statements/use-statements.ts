'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { StatementTemplate, StatementTemplateInput } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { GL_API, reportKeys } from '../reports/api'

const URL = `${GL_API}/statement-templates`

export function useStatementTemplates() {
  const { empresa } = useEmpresa()
  return useQuery<StatementTemplate[]>({ queryKey: ['gl', 'statements', empresa.id], queryFn: () => apiFetch(URL) })
}

export function useStatementMutations() {
  const qc = useQueryClient()
  const onSuccess = () => {
    void qc.invalidateQueries({ queryKey: reportKeys.report })
    return qc.invalidateQueries({ queryKey: ['gl', 'statements'] })
  }
  const save = useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: StatementTemplateInput }) =>
      apiFetch<StatementTemplate>(id ? `${URL}/${id}` : URL, { method: id ? 'PUT' : 'POST', json: input }),
    onSuccess,
  })
  const deactivate = useMutation({
    mutationFn: (id: string) => apiFetch(`${URL}/${id}/deactivate`, { method: 'POST' }),
    onSuccess,
  })
  return { save, deactivate }
}
