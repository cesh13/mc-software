'use client'

import { useState } from 'react'
import type { Money } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { todayIso } from '@/components/inventario/format'
import { ApplyGrid } from './ApplyGrid'
import { AR, toApplications, usePending, type Applied } from './use-cobros'

export type Credit = { type: 'receipt' | 'document'; id: string; number: string; partyId: string; partyName: string; available: Money }

// Uses what a customer has in favour to pay documents. No money moves.
export function ApplyDialog({ credit, onClose }: { credit: Credit; onClose: () => void }) {
  const pending = usePending(credit.partyId)
  const [date, setDate] = useState(todayIso())
  const [value, setValue] = useState<Applied>({})
  const save = useApiMutation((json: unknown) => apiFetch(`${AR}/documents/apply`, { json }))
  const applications = toApplications(value)
  async function submit() {
    try {
      await save.mutateAsync({ creditType: credit.type, creditId: credit.id, date, applications })
      onClose()
    } catch {
      // Shown below.
    }
  }
  return (
    <Dialog open wide title={`Aplicar saldo a favor de ${credit.partyName}`} onClose={onClose} footer={
      <><Button onClick={onClose}>Cancelar (Esc)</Button><Button variant="primary" disabled={save.isPending || !applications.length} onClick={() => void submit()}>Aplicar</Button></>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{credit.number} tiene <b>{formatMoney(credit.available)}</b> sin aplicar.</p>
        <Field label="Fecha" className="max-w-[11rem]"><DateInput value={date} onChange={setDate} /></Field>
        {pending.isLoading && <Loading />}
        {pending.data && <ApplyGrid docs={pending.data} amount={credit.available} value={value} onChange={setValue} />}
        {(save.error ?? pending.error) != null && <Alert>{errorMessage(save.error ?? pending.error)}</Alert>}
      </div>
    </Dialog>
  )
}
