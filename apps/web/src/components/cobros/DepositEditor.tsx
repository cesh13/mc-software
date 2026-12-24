'use client'

import { useState } from 'react'
import { addMoney, RECEIPT_FORM_LABELS, type Receipt } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { useApi, useApiMutation } from '@/lib/use-api'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { todayIso } from '@/components/inventario/format'
import { cx } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { AR } from './use-cobros'

// Every receipt in the till that can go to the bank on that day comes marked.
export function DepositEditor({ onClose }: { onClose: () => void }) {
  const { empresa } = useEmpresa()
  const pending = useApi<Receipt[]>(`${AR}/receipts`, { pendingDeposit: 1 })
  const [f, setF] = useState({ date: todayIso(), accountId: null as string | null, reference: '' })
  const [skip, setSkip] = useState<ReadonlySet<string>>(new Set())
  const [localError, setLocalError] = useState<string | null>(null)
  const save = useApiMutation((json: unknown) => apiFetch(`${AR}/deposits`, { json }))
  const postdated = (r: Receipt) => !!r.checkDate && r.checkDate > f.date
  const rows = (pending.data ?? []).filter((r) => r.date <= f.date)
  const chosen = rows.filter((r) => !postdated(r) && !skip.has(r.id))
  const sum = (form?: string) => addMoney('0.00', ...chosen.filter((r) => !form || r.form === form).map((r) => r.amount))
  const toggle = (id: string) => setSkip((cur) => { const next = new Set(cur); if (!next.delete(id)) next.add(id); return next })

  async function submit() {
    if (save.isPending) return
    if (!f.accountId) return setLocalError('Elija la cuenta de banco.')
    if (!chosen.length) return setLocalError('Marque al menos un recibo.')
    setLocalError(null)
    try {
      await save.mutateAsync({ ...f, receiptIds: chosen.map((r) => r.id) })
      onClose()
    } catch {
      // Shown below.
    }
  }
  const error = localError ?? (save.error != null ? errorMessage(save.error) : null)
  return (
    <div className="max-w-5xl">
      <PageHeader title="Nueva remesa" subtitle={empresa.name} />
      <div className="mb-3"><ActionToolbar actions={{ grabar: save.isPending ? undefined : () => void submit(), cancelar: onClose }} /></div>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Fecha"><DateInput value={f.date} onChange={(date) => setF({ ...f, date })} /></Field>
        <Field label="Cuenta de banco" className="col-span-2"><AccountPicker detailOnly value={f.accountId} ariaLabel="Cuenta de banco" onChange={(a) => setF((cur) => ({ ...cur, accountId: a?.id ?? null }))} /></Field>
        <Field label="No. de remesa del banco"><Input value={f.reference} maxLength={60} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      </div>
      <p className="mb-2 text-sm">Efectivo <b className="tabular-nums">{formatMoney(sum('EF'))}</b> · Cheques <b className="tabular-nums">{formatMoney(sum('CH'))}</b> · Total <b className="tabular-nums">{formatMoney(sum())}</b></p>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {pending.isLoading && <Loading />}
      {pending.error != null && <Alert>{errorMessage(pending.error)}</Alert>}
      {pending.data && !rows.length && <p className="py-6 text-sm text-gray-500">No hay efectivo ni cheques en caja hasta esa fecha.</p>}
      {rows.length > 0 && (
        <Table aria-label="Recibos en caja">
          <thead><tr><Th className="w-10"><span className="sr-only">Incluir</span></Th><Th className="w-24">Fecha</Th><Th className="w-24">Recibo</Th><Th>Cliente</Th><Th className="w-24">Forma</Th><Th>Cheque</Th><Th className="w-28 text-right">Monto</Th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const late = postdated(r)
              return (
                <tr key={r.id} className={cx(late && 'text-gray-500')}>
                  <Td><input type="checkbox" aria-label={`Incluir recibo ${r.number}`} disabled={late} checked={!late && !skip.has(r.id)} onChange={() => toggle(r.id)} /></Td>
                  <Td>{formatDate(r.date)}</Td><Td className="font-mono text-xs">{r.number}</Td><Td>{r.partyName}</Td><Td>{RECEIPT_FORM_LABELS[r.form]}</Td>
                  <Td>{r.checkNumber} {r.bank}{late && <span className="block text-xs">Postfechado: se cobra desde el {formatDate(r.checkDate)}</span>}</Td><MoneyTd value={r.amount} />
                </tr>
              )
            })}
          </tbody>
        </Table>
      )}
    </div>
  )
}
