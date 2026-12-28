'use client'

import { useState } from 'react'
import { BNK_DIRECTION_LABELS, isZeroMoney, type BankDocument } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { TotalsBar } from '@/components/contabilidad/entries/TotalsBar'
import { CounterpartGrid } from '@/components/modulo/CounterpartGrid'
import { SectionTitle } from '@/components/modulo/detail'
import { BANK_API, useModuleMutation } from '@/components/modulo/use-module'
import { SupplierPicker } from '@/components/terceros/SupplierPicker'
import { DateInput } from '@/components/ui/date-input'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { ActionToolbar } from '@/components/ui/toolbar'
import { PaymentsGrid } from './PaymentsGrid'
import { useDocumentDraft } from './use-document-draft'

// Capture of a cheque, remesa, nota or transferencia. The person writes the
// counterpart; the bank, supplier and tax lines are added when it is saved.
export function DocumentEditor(p: { doc: BankDocument | null; defaultAccountId: string; onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const d = useDocumentDraft(p.doc, p.defaultAccountId)
  const { h, set, type } = d
  const [localError, setLocalError] = useState<string | null>(null)
  const save = useModuleMutation((json: unknown) =>
    apiFetch<BankDocument>(`${BANK_API}/documents${p.doc ? `/${p.doc.id}` : ''}`, { method: p.doc ? 'PUT' : 'POST', json }))
  const transfer = type?.kind === 'transfer'

  async function submit() {
    if (save.isPending) return
    const body = d.build()
    if (typeof body === 'string') return setLocalError(body)
    setLocalError(null)
    try {
      p.onSaved((await save.mutateAsync(body)).id)
    } catch {
      // Shown below.
    }
  }
  return (
    <div>
      <PageHeader title={p.doc ? `Modificar ${p.doc.typeName.toLowerCase()} ${p.doc.number}` : 'Nuevo documento bancario'} subtitle={empresa.name} />
      <div className="mb-3"><ActionToolbar actions={{ grabar: () => void submit(), cancelar: p.onClose }} /></div>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Cuenta bancaria" className="col-span-2">
          <Select autoFocus value={h.accountId} disabled={!!p.doc} onChange={(e) => set({ accountId: e.target.value })}>
            <option value="">Elija…</option>
            {d.accounts.map((a) => <option key={a.id} value={a.id}>{a.bankName} · {a.number} - {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Operación">
          <Select value={h.typeId} disabled={!!p.doc} onChange={(e) => set({ typeId: e.target.value, destAccountId: '', postDatedFor: '' })}>
            <option value="">Elija…</option>
            {d.types.map((t) => <option key={t.id} value={t.id}>{t.code} - {t.name} ({BNK_DIRECTION_LABELS[t.direction].toLowerCase()})</option>)}
          </Select>
        </Field>
        <Field label="Número">
          <Input value={h.number} maxLength={20} className="font-mono" disabled={!!p.doc && type?.kind === 'check'}
            placeholder={type?.kind === 'check' ? d.account?.nextCheckNumber ?? 'Escriba el número' : 'Automático'} onChange={(e) => set({ number: e.target.value })} />
        </Field>
        <Field label="Fecha"><DateInput value={h.date} onChange={(date) => set({ date })} /></Field>
        <Field label="Monto"><MoneyInput value={h.amount} onChange={(amount) => set({ amount })} /></Field>
        {transfer && (
          <Field label="Cuenta propia de destino" className="col-span-2">
            <Select value={h.destAccountId} onChange={(e) => set({ destAccountId: e.target.value })}>
              <option value="">Ninguna: el dinero sale de la empresa</option>
              {d.accounts.filter((a) => a.id !== h.accountId).map((a) => <option key={a.id} value={a.id}>{a.bankName} · {a.number} - {a.name}</option>)}
            </Select>
          </Field>
        )}
        {d.usesLiof && <Field label="Impuesto a operaciones financieras"><MoneyInput value={d.liof} onChange={d.setLiof} /></Field>}
        {type?.kind === 'check' && <Field label="Se cobra desde"><DateInput value={h.postDatedFor} onChange={(postDatedFor) => set({ postDatedFor })} /></Field>}
        {!h.destAccountId && (
          <>
            {can('pty.party.view') && (
              <Field label="Proveedor" className="col-span-2">
                <SupplierPicker value={d.supplier} onChange={(v) => {
                  d.setSupplier(v)
                  if (v.party && !h.payeeName) set({ payeeName: v.party.name.slice(0, 100) })
                }} />
              </Field>
            )}
            <Field label={d.outgoing ? 'A nombre de' : 'Recibido de'} className="col-span-2">
              <Input value={h.payeeName} maxLength={100} onChange={(e) => set({ payeeName: e.target.value })} />
            </Field>
          </>
        )}
        <Field label="Concepto" className="col-span-2 lg:col-span-4"><Input value={h.concept} maxLength={200} onChange={(e) => set({ concept: e.target.value })} /></Field>
      </div>
      {d.outgoing && d.supplier.party && !h.destAccountId && d.payablesActive && (
        <PaymentsGrid documents={d.payable} payments={d.payments} total={d.paidTotal}
          onChange={(next, sum) => {
            d.setPayments(next)
            // Marking documents first and letting them give the amount is the usual way.
            if (isZeroMoney(h.amount) || h.amount === d.paidTotal) set({ amount: sum })
          }} />
      )}
      <SectionTitle>Contrapartida</SectionTitle>
      {h.destAccountId
        ? <p className="text-sm text-gray-600">No hace falta: el dinero pasa de una cuenta propia a la otra.</p>
        : <CounterpartGrid lines={d.lines} onChange={d.setLines} missing={d.missing} />}
      <TotalsBar {...d.totals} />
      <p className="mt-1 text-xs text-gray-500">Los totales ya incluyen la línea del banco, los comprobantes pagados y el impuesto.</p>
      {(localError || save.error != null) && <div className="mt-3"><Alert>{localError ?? errorMessage(save.error)}</Alert></div>}
    </div>
  )
}
