'use client'

import { useRef, useState } from 'react'
import { compareMoney, RECEIPT_FORM_LABELS, RECEIPT_FORMS, ZERO, type Receipt, type ReceiptForm } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatMoney } from '@/lib/format'
import { useApiMutation } from '@/lib/use-api'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { todayIso } from '@/components/inventario/format'
import { CustomerPicker, noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useSalespeople } from '@/components/ventas/use-sales'
import { ApplyGrid } from './ApplyGrid'
import { AR, sumApplied, toApplications, usePending, type Applied } from './use-cobros'

const blank = () => ({ date: todayIso(), form: 'EF' as ReceiptForm, amount: '', accountId: null as string | null, bank: '', checkNumber: '', checkDate: '', reference: '', collectorId: '', notes: '' })

export function ReceiptEditor({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const people = useSalespeople()
  const [customer, setCustomer] = useState<SupplierValue>(noSupplier)
  const [f, setF] = useState(blank)
  const [applied, setApplied] = useState<Applied>({})
  const [localError, setLocalError] = useState<string | null>(null)
  const clientRef = useRef(crypto.randomUUID())
  const set = (patch: Partial<typeof f>) => setF((cur) => ({ ...cur, ...patch }))
  const partyId = customer.party?.id
  const pending = usePending(partyId)
  const save = useApiMutation((json: unknown) => apiFetch<Receipt>(`${AR}/receipts`, { json }))
  const check = f.form === 'CH'
  const inBank = f.form === 'DP' || f.form === 'TR'

  async function submit() {
    if (save.isPending) return
    if (!partyId) return setLocalError('Elija el cliente.')
    if (!f.amount || compareMoney(f.amount, ZERO) <= 0) return setLocalError('Escriba el monto recibido.')
    if (compareMoney(sumApplied(applied), f.amount) > 0) return setLocalError('Lo aplicado es más que el monto recibido.')
    setLocalError(null)
    try {
      const only = (on: boolean, v: string) => (on ? v || null : null)
      onSaved((await save.mutateAsync({
        ...f, clientRef: clientRef.current, partyId, accountId: inBank ? f.accountId : null, bank: only(check, f.bank), checkNumber: only(check, f.checkNumber),
        checkDate: only(check, f.checkDate), collectorId: f.collectorId || null, applications: toApplications(applied),
      })).id)
    } catch {
      // Shown below.
    }
  }

  const error = localError ?? (save.error != null ? errorMessage(save.error) : null)
  return (
    <div>
      <PageHeader title="Nuevo recibo de cobro" subtitle={empresa.name} />
      <div className="mb-3"><ActionToolbar actions={{ grabar: save.isPending ? undefined : () => void submit(), cancelar: onClose }} /></div>
      <div className="mb-4 grid max-w-5xl grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Cliente" className="col-span-2"><CustomerPicker autoFocus value={customer} onChange={(v) => { if (v.party?.id !== partyId) setApplied({}); setCustomer(v) }} /></Field>
        <Field label="Fecha"><DateInput value={f.date} onChange={(date) => set({ date })} /></Field>
        <Field label="Cobrador">
          <Select value={f.collectorId} onChange={(e) => set({ collectorId: e.target.value })}><option value="">(ninguno)</option>{(people.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} - {p.name}</option>)}</Select>
        </Field>
        <Field label="Forma de pago"><Select value={f.form} onChange={(e) => set({ form: e.target.value as ReceiptForm })}>{RECEIPT_FORMS.map((x) => <option key={x} value={x}>{RECEIPT_FORM_LABELS[x]}</option>)}</Select></Field>
        <Field label="Monto recibido"><MoneyInput value={f.amount} onChange={(amount) => set({ amount })} /></Field>
        {check && <>
          <Field label="Banco del cheque"><Input value={f.bank} maxLength={60} onChange={(e) => set({ bank: e.target.value })} /></Field>
          <Field label="No. de cheque"><Input value={f.checkNumber} maxLength={30} onChange={(e) => set({ checkNumber: e.target.value })} /></Field>
          <Field label="Se cobra desde" hint="Solo si es postfechado."><DateInput value={f.checkDate} onChange={(checkDate) => set({ checkDate })} /></Field>
        </>}
        {inBank && <>
          <Field label="Cuenta de banco" className="col-span-2"><AccountPicker detailOnly value={f.accountId} ariaLabel="Cuenta de banco" onChange={(a) => set({ accountId: a?.id ?? null })} /></Field>
        </>}
        {!check && <Field label="Referencia"><Input value={f.reference} maxLength={60} onChange={(e) => set({ reference: e.target.value })} /></Field>}
        <Field label="Observaciones" className="col-span-2"><Input value={f.notes} maxLength={300} onChange={(e) => set({ notes: e.target.value })} /></Field>
      </div>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {partyId && (
        <section className="max-w-5xl">
          <h2 className="mb-1 text-sm font-semibold">Documentos que paga</h2>
          {pending.isLoading && <Loading />}
          {pending.error != null && <Alert>{errorMessage(pending.error)}</Alert>}
          {pending.data && <ApplyGrid docs={pending.data} amount={f.amount || ZERO} value={applied} onChange={setApplied} />}
        </section>
      )}
      {!partyId && <p className="text-sm text-gray-600">Elija el cliente para ver lo que debe{f.amount && ` y repartir los ${formatMoney(f.amount)}`}.</p>}
    </div>
  )
}
