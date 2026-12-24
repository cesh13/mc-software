'use client'

import { useState } from 'react'
import { CONCEPT_KIND_LABELS, type ConceptAccount, type PayConcept } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { useCostCenters } from '@/components/contabilidad/entries/use-gl-setup'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { Td, Th } from '@/components/ui/table'
import { EntrySettings } from './EntrySettings'
import { PAY_API, useConcepts, usePay, usePayMutation } from './use-payroll'

// Which account each concept goes to, for all or for one cost center.
export function AccountsScreen() {
  const { empresa } = useEmpresa()
  const editable = usePermissions().can('pay.config.manage')
  const [center, setCenter] = useState('')
  const concepts = useConcepts()
  const centers = useCostCenters()
  const accounts = usePay<ConceptAccount[]>('/concepts/accounts')
  const save = usePayMutation((v: ConceptAccount) => apiFetch(`${PAY_API}/concepts/accounts`, { method: 'PUT', json: v }))
  const error = concepts.error ?? accounts.error ?? save.error

  function change(c: PayConcept, side: 'debitAccountId' | 'creditAccountId', id: string | null) {
    const old = accounts.data?.find((a) => a.conceptId === c.id && (a.costCenterId ?? '') === center)
    save.mutate({
      conceptId: c.id, costCenterId: center || null, debitAccountId: old?.debitAccountId ?? null, creditAccountId: old?.creditAccountId ?? null, [side]: id,
    })
  }
  const picker = (c: PayConcept, side: 'debitAccountId' | 'creditAccountId', label: string) => (
    <AccountPicker
      key={`${c.id}-${center}`} detailOnly disabled={!editable} ariaLabel={`${label} de ${c.name}`}
      value={accounts.data?.find((a) => a.conceptId === c.id && (a.costCenterId ?? '') === center)?.[side] ?? null}
      onChange={(a) => change(c, side, a?.id ?? null)}
    />
  )
  return (
    <div>
      <PageHeader title="Cuentas contables de planilla" subtitle={empresa.name} />
      <EntrySettings />
      <div className="mb-3 mt-6 flex flex-wrap items-end gap-3">
        <Field label="Cuentas para" className="w-72">
          <Select value={center} onChange={(e) => setCenter(e.target.value)}>
            <option value="">Todos los centros de costo</option>
            {(centers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
          </Select>
        </Field>
        <p className="pb-2 text-sm text-gray-600">{center ? 'Escriba solo las que cambian; las vacías usan la cuenta general.' : 'Se usan cuando el centro de costo no tiene una propia.'} Se graban al elegirlas.</p>
      </div>
      {error != null && <div className="mb-3"><Alert>{errorMessage(error)}</Alert></div>}
      {(concepts.isLoading || accounts.isLoading) && <Loading />}
      {concepts.data?.length === 0 && <Alert kind="info">Cargue primero los conceptos en Parámetros de ley.</Alert>}
      {!!concepts.data?.length && accounts.data && (
        <div className="rounded-md border border-gray-200 bg-white">
          <table aria-label="Cuentas por concepto" className="w-full border-collapse text-sm">
            <thead><tr><Th>Concepto</Th><Th className="w-32">Clase</Th><Th className="w-72">Cuenta de cargo</Th><Th className="w-72">Cuenta de abono</Th></tr></thead>
            <tbody>
              {concepts.data.map((c) => (
                <tr key={c.id}>
                  <Td>{c.name}</Td><Td>{CONCEPT_KIND_LABELS[c.kind]}</Td>
                  <Td>{c.kind !== 'descuento' && picker(c, 'debitAccountId', 'Cuenta de cargo')}</Td>
                  <Td>{c.kind !== 'ingreso' && picker(c, 'creditAccountId', 'Cuenta de abono')}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
