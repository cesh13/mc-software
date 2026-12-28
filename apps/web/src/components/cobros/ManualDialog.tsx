'use client'

import { useState } from 'react'
import { compareMoney, ZERO } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useApiMutation } from '@/lib/use-api'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { todayIso } from '@/components/inventario/format'
import { CustomerPicker, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { ApplyGrid } from './ApplyGrid'
import { AR, sumApplied, toApplications, usePending, type Applied } from './use-cobros'

// Cargo o abono interno: does not go to Hacienda nor to the VAT books.
export function ManualDialog({ kind, customer: initial, onClose }: { kind: 'charge' | 'credit'; customer: SupplierValue; onClose: () => void }) {
  const credit = kind === 'credit'
  const [customer, setCustomer] = useState(initial)
  const [f, setF] = useState({ date: todayIso(), dueDate: '', total: '', concept: '', counterAccountId: null as string | null })
  const [applied, setApplied] = useState<Applied>({})
  const [localError, setLocalError] = useState<string | null>(null)
  const set = (patch: Partial<typeof f>) => setF((cur) => ({ ...cur, ...patch }))
  const partyId = customer.party?.id
  const pending = usePending(credit ? partyId : null)
  const save = useApiMutation((json: unknown) => apiFetch(`${AR}/documents`, { json }))

  async function submit() {
    if (save.isPending) return
    if (!partyId) return setLocalError('Elija el cliente.')
    if (!f.total || compareMoney(f.total, ZERO) <= 0) return setLocalError('Escriba el monto.')
    if (f.concept.trim().length < 3) return setLocalError('Escriba el concepto.')
    if (!f.counterAccountId) return setLocalError('Elija la cuenta contable.')
    if (compareMoney(sumApplied(applied), f.total) > 0) return setLocalError('Lo aplicado es más que el abono.')
    setLocalError(null)
    try {
      await save.mutateAsync({ ...f, kind, partyId, dueDate: credit ? null : f.dueDate || null, applications: credit ? toApplications(applied) : [] })
      onClose()
    } catch {
      // Shown below.
    }
  }

  return (
    <Dialog open wide title={credit ? 'Agregar abono interno' : 'Agregar cargo interno'} onClose={onClose} footer={
      <><Button onClick={onClose}>Cancelar (Esc)</Button><Button variant="primary" disabled={save.isPending} onClick={() => void submit()}>Grabar</Button></>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">{credit ? 'Baja lo que debe el cliente' : 'Sube lo que debe el cliente'} sin emitir un documento fiscal. Si corrige una venta, use una nota de {credit ? 'crédito' : 'débito'} desde Facturación.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cliente" className="col-span-2"><CustomerPicker autoFocus value={customer} onChange={(v) => { if (v.party?.id !== partyId) setApplied({}); setCustomer(v) }} /></Field>
          <Field label="Fecha"><DateInput value={f.date} onChange={(date) => set({ date })} /></Field>
          <Field label="Monto"><MoneyInput value={f.total} onChange={(total) => set({ total })} /></Field>
          <Field label="Concepto" className={credit ? 'col-span-2' : undefined}><Input value={f.concept} maxLength={200} onChange={(e) => set({ concept: e.target.value })} /></Field>
          {!credit && <Field label="Vence"><DateInput value={f.dueDate} onChange={(dueDate) => set({ dueDate })} /></Field>}
          <Field label="Cuenta contable" className="col-span-2" hint={credit ? 'Contra qué cuenta se rebaja, por ejemplo cuentas incobrables.' : 'De dónde sale el cargo, por ejemplo intereses por mora.'}>
            <AccountPicker detailOnly value={f.counterAccountId} ariaLabel="Cuenta contable" onChange={(a) => set({ counterAccountId: a?.id ?? null })} />
          </Field>
        </div>
        {credit && pending.data && <ApplyGrid docs={pending.data} amount={f.total || ZERO} value={applied} onChange={setApplied} />}
        {(localError || save.error != null) && <Alert>{localError ?? errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  )
}
