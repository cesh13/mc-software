'use client'

import { useState, type KeyboardEvent } from 'react'
import { addMoney, isZeroMoney, periodLabel, splitMoney, ZERO, type Account, type Budget, type BudgetRow } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { AccountPicker } from '../AccountPicker'
import { useCostCenters } from '../reports/api'
import { budgetKey } from './BudgetScreen'
import { useBudgetMutations } from './use-budget'

export function BudgetRowDialog({ budget, period, row, onSaved, onClose }: {
  budget: Budget
  period: string
  // null = new row.
  row: BudgetRow | null
  onSaved: (key: string) => void
  onClose: () => void
}) {
  const centers = useCostCenters()
  const { saveRow } = useBudgetMutations()
  const [account, setAccount] = useState<Account | null>(null)
  const [centerId, setCenterId] = useState(row?.costCenterId ?? '')
  const [months, setMonths] = useState<string[]>(row?.months ?? budget.periods.map(() => ZERO))
  const [helper, setHelper] = useState(ZERO)

  const accountId = row?.accountId ?? account?.id ?? null
  // Picking an account that already has a budget would silently replace it.
  const taken = !row && accountId ? budget.rows.find((r) => budgetKey(r) === `${accountId}|${centerId}`) : undefined
  const total = addMoney(...months)
  const ready = !!accountId && !taken && !isZeroMoney(total) && !saveRow.isPending

  async function save() {
    if (!ready || !accountId) return
    const costCenterId = centerId || null
    try {
      await saveRow.mutateAsync({ period, accountId, costCenterId, months })
      onSaved(budgetKey({ accountId, costCenterId }))
    } catch {
      // Shown below.
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'F10') return
    e.preventDefault()
    void save()
  }

  return (
    <Dialog
      open
      wide
      title={row ? `Presupuesto de ${row.code} - ${row.name}` : `Agregar al presupuesto · ${budget.fiscalYear.name}`}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-sm font-semibold tabular-nums">Total del año: {formatMoney(total)}</span>
          <Button onClick={onClose}>Cancelar (Esc)</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void save()}>Grabar (F10)</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4" onKeyDown={onKeyDown}>
        {row?.costCenterCode && <p className="text-sm text-gray-600">Centro de costo: {row.costCenterCode} - {row.costCenterName}</p>}
        {!row && (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="budget-account" className="text-xs font-medium uppercase tracking-wide text-gray-500">Cuenta de detalle</label>
              <AccountPicker
                id="budget-account"
                autoFocus
                detailOnly
                value={accountId}
                onChange={(a) => {
                  setAccount(a)
                  if (!a?.requiresCostCenter) setCenterId('')
                }}
              />
            </div>
            <Field label="Centro de costo" hint={account && !account.requiresCostCenter ? 'Esta cuenta no usa centro de costo.' : undefined}>
              <Select value={centerId} disabled={!account?.requiresCostCenter} onChange={(e) => setCenterId(e.target.value)}>
                <option value="">(toda la cuenta)</option>
                {centers.data?.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
              </Select>
            </Field>
          </div>
        )}
        {taken && <Alert kind="warning">Esa cuenta ya tiene presupuesto en este ejercicio; ciérrelo y use Modificar.</Alert>}
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-gray-200 bg-gray-50 p-3">
          <Field label="Llenar con un monto" className="w-40"><MoneyInput value={helper} onChange={setHelper} /></Field>
          <Button disabled={isZeroMoney(helper)} title="Divide el monto entre los meses del año" onClick={() => setMonths(splitMoney(helper, months.length))}>
            Es anual: repartir
          </Button>
          <Button disabled={isZeroMoney(helper)} title="Escribe el mismo monto en cada mes" onClick={() => setMonths(months.map(() => helper))}>
            Es mensual: repetir
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {budget.periods.map((p, i) => (
            <Field key={p} label={periodLabel(p)}>
              <MoneyInput
                autoFocus={!!row && i === 0}
                value={months[i]}
                onChange={(v) => setMonths((all) => all.map((m, j) => (j === i ? v : m)))}
              />
            </Field>
          ))}
        </div>
        {saveRow.error && <Alert>{errorMessage(saveRow.error)}</Alert>}
      </div>
    </Dialog>
  )
}
