'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Budget, BudgetCopyInput, BudgetRowInput } from '@accounting/shared'
import { apiFetch, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { GL_API, reportKeys } from '../reports/api'

// Budget of the fiscal year that contains `period`.
export function useBudget(period: string) {
  const { empresa } = useEmpresa()
  return useQuery<Budget>({
    queryKey: ['gl', 'budget', empresa.id, period],
    queryFn: () => apiFetch(`${GL_API}/budgets${qs({ period })}`),
  })
}

export function useBudgetMutations() {
  const qc = useQueryClient()
  const onSuccess = () => {
    void qc.invalidateQueries({ queryKey: reportKeys.report })
    return qc.invalidateQueries({ queryKey: ['gl', 'budget'] })
  }
  const saveRow = useMutation({
    mutationFn: (input: BudgetRowInput) => apiFetch<Budget>(`${GL_API}/budgets/row`, { method: 'PUT', json: input }),
    onSuccess,
  })
  const copy = useMutation({
    mutationFn: (input: BudgetCopyInput) => apiFetch<Budget>(`${GL_API}/budgets/copy`, { json: input }),
    onSuccess,
  })
  return { saveRow, copy }
}

// The year stepper names a fiscal year by its closing month (December for the calendar year).
export const yearPeriod = (year: number) => `${year}-12`
