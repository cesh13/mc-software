'use client'

import { useEffect, useState } from 'react'
import type { CustomerTerms } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { CustomerPicker, noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { SALES, useSalespeople } from '@/components/ventas/use-sales'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { ActionToolbar } from '@/components/ui/toolbar'
import { AR } from './use-cobros'

type Terms = CustomerTerms & { balance: string }

// Condiciones de crédito. Name, NRC and address belong to Clientes y proveedores.
export function CustomersScreen() {
  const { empresa } = useEmpresa()
  const [customer, setCustomer] = useState<SupplierValue>(noSupplier)
  const partyId = customer.party?.id
  const terms = useApi<Terms>(`${AR}/customers/${partyId}/terms`, {}, { enabled: !!partyId })
  return (
    <div className="max-w-4xl">
      <PageHeader title="Crédito de clientes" subtitle={empresa.name} />
      <Field label="Cliente" className="mb-3 max-w-md"><CustomerPicker autoFocus value={customer} onChange={setCustomer} /></Field>
      {!partyId && <p className="text-sm text-gray-600">Elija un cliente para ver su límite, su plazo y su saldo. Los clientes se crean en Terceros › Clientes y proveedores.</p>}
      {terms.isLoading && partyId && <Loading />}
      {terms.error != null && <Alert>{errorMessage(terms.error)}</Alert>}
      {partyId && terms.data && <TermsForm key={partyId} terms={terms.data} />}
    </div>
  )
}

const formOf = (t: Terms) => ({
  creditLimit: t.creditLimit ?? '', creditDays: String(t.creditDays), salespersonId: t.salespersonId ?? '', accountId: t.accountId,
  priceListId: t.priceListId ?? '', isExempt: t.isExempt, isSuspended: t.isSuspended, notes: t.notes ?? '',
})

function TermsForm({ terms }: { terms: Terms }) {
  const { can } = usePermissions()
  const editable = can('ar.terms.manage')
  const people = useSalespeople()
  const lists = useApi<{ id: string; code: string; name: string }[]>(`${SALES}/price-lists`, {}, { enabled: can('sal.document.view') })
  const [f, setF] = useState(() => formOf(terms))
  const [localError, setLocalError] = useState<string | null>(null)
  const set = (patch: Partial<typeof f>) => setF((cur) => ({ ...cur, ...patch }))
  const save = useApiMutation((json: unknown) => apiFetch(`${AR}/customers/${terms.partyId}/terms`, { method: 'PUT', json }))
  useEffect(() => setF(formOf(terms)), [terms])

  function submit() {
    const days = Number(f.creditDays || 0)
    if (!Number.isInteger(days) || days < 0 || days > 365) return setLocalError('Los días de crédito van de 0 a 365.')
    setLocalError(null)
    save.mutate({ ...f, creditDays: days, creditLimit: f.creditLimit || null, salespersonId: f.salespersonId || null, priceListId: f.priceListId || null })
  }
  return (
    <div>
      <p className="mb-3 text-sm">Saldo actual: <b className="tabular-nums">{formatMoney(terms.balance)}</b></p>
      <div className="mb-3"><ActionToolbar actions={{ grabar: editable && !save.isPending ? submit : undefined }} /></div>
      <fieldset disabled={!editable} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Límite de crédito" hint="Vacío: sin límite."><MoneyInput value={f.creditLimit} onChange={(creditLimit) => set({ creditLimit })} /></Field>
        <Field label="Días de crédito"><Input value={f.creditDays} inputMode="numeric" maxLength={3} className="text-right tabular-nums" onChange={(e) => set({ creditDays: e.target.value })} /></Field>
        <Field label="Vendedor"><Select value={f.salespersonId} onChange={(e) => set({ salespersonId: e.target.value })}><option value="">(ninguno)</option>{(people.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} - {p.name}</option>)}</Select></Field>
        <Field label="Lista de precios"><Select value={f.priceListId} onChange={(e) => set({ priceListId: e.target.value })}><option value="">Precio general</option>{(lists.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} - {p.name}</option>)}</Select></Field>
        <Field label="Cuenta contable del cliente" className="col-span-2" hint="Vacía: la cuenta general de clientes."><AccountPicker detailOnly disabled={!editable} value={f.accountId} ariaLabel="Cuenta contable del cliente" onChange={(a) => set({ accountId: a?.id ?? null })} /></Field>
        <Field label="Observaciones" className="col-span-2 sm:col-span-3"><Input value={f.notes} maxLength={300} onChange={(e) => set({ notes: e.target.value })} /></Field>
        <div className="col-span-2 flex flex-col gap-2 sm:col-span-3">
          <Checkbox label="Cliente exento de IVA" checked={f.isExempt} onChange={(e) => set({ isExempt: e.target.checked })} />
          <Checkbox label="Crédito suspendido" checked={f.isSuspended} onChange={(e) => set({ isSuspended: e.target.checked })} />
        </div>
      </fieldset>
      <div className="mt-3">
        {(localError || save.error != null) && <Alert>{localError ?? errorMessage(save.error)}</Alert>}
        {save.isSuccess && !localError && <Alert kind="success">Condiciones grabadas.</Alert>}
      </div>
    </div>
  )
}
