'use client'

import { useState } from 'react'
import { isZeroMoney, ZERO, type Money } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { PaymentsGrid } from '@/components/bancos/PaymentsGrid'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { todayIso } from '@/components/inventario/format'
import { AP_API, useModuleMutation } from '@/components/modulo/use-module'
import { noSupplier, SupplierPicker } from '@/components/terceros/SupplierPicker'
import { DateInput } from '@/components/ui/date-input'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useOpenDocuments } from './use-ap'

const blank = () => ({ date: todayIso(), reference: '', counterAccountId: null as string | null, reason: '' })

// Cancelación de comprobantes (legacy cppcan01): payments that do not leave from a bank.
export function PaymentsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [supplier, setSupplier] = useState(noSupplier)
  const [h, setH] = useState(blank)
  const [outside, setOutside] = useState(false)
  const [payments, setPayments] = useState<{ map: Map<string, Money>; total: Money }>({ map: new Map(), total: ZERO })
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const open = useOpenDocuments(supplier.party?.id)
  const save = useModuleMutation((json: unknown) => apiFetch(`${AP_API}/payments`, { json }))

  async function submit() {
    if (save.isPending) return
    const applications = [...payments.map].filter(([, v]) => !isZeroMoney(v)).map(([documentId, amount]) => ({ documentId, amount }))
    const problem = !supplier.party ? 'Elija el proveedor de la lista.'
      : !applications.length ? 'Marque al menos un comprobante.'
        : !h.reference.trim() ? 'Escriba la referencia.'
          : outside ? (!h.reason.trim() ? 'Escriba el motivo.' : null) : !h.counterAccountId ? 'Elija la cuenta de contrapartida.' : null
    if (problem) return setMessage({ kind: 'error', text: problem })
    try {
      await save.mutateAsync({ ...h, counterAccountId: outside ? null : h.counterAccountId, partyId: supplier.party!.id, applications })
      setMessage({ kind: 'success', text: 'Abono registrado. Puede verlo, o anularlo, en cada comprobante.' })
      setPayments({ map: new Map(), total: ZERO })
      setH({ ...blank(), date: h.date })
    } catch (e) {
      setMessage({ kind: 'error', text: errorMessage(e) })
    }
  }
  return (
    <div>
      <PageHeader title="Abonos sin Bancos" subtitle={empresa.name} />
      <div className="mb-3"><ActionToolbar actions={{ grabar: can('ap.payment.create') ? () => void submit() : undefined }} /></div>
      <div className="mb-3"><Alert kind="info">Use esta pantalla solo para pagos en efectivo, compensaciones o arreglos. Los cheques y transferencias se hacen en Bancos › Emisión de documentos y abonan solos.</Alert></div>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Proveedor" className="col-span-2"><SupplierPicker value={supplier} onChange={(v) => { setSupplier(v); setPayments({ map: new Map(), total: ZERO }) }} /></Field>
        <Field label="Fecha"><DateInput value={h.date} onChange={(date) => setH({ ...h, date })} /></Field>
        <Field label="Referencia"><Input value={h.reference} maxLength={60} placeholder="Recibo, vale…" onChange={(e) => setH({ ...h, reference: e.target.value })} /></Field>
        {outside
          ? <Field label="Motivo" className="col-span-2"><Input value={h.reason} maxLength={200} onChange={(e) => setH({ ...h, reason: e.target.value })} /></Field>
          : <Field label="Cuenta de contrapartida" hint="Caja, por ejemplo. Se crea la partida." className="col-span-2"><AccountPicker detailOnly value={h.counterAccountId} ariaLabel="Cuenta de contrapartida" onChange={(a) => setH({ ...h, counterAccountId: a?.id ?? null })} /></Field>}
        <Checkbox label="Contabilidad ya tiene este pago: no crear partida" checked={outside} onChange={(e) => setOutside(e.target.checked)} />
      </div>
      {open.error != null && <Alert>{errorMessage(open.error)}</Alert>}
      {supplier.party && open.data && (
        <PaymentsGrid documents={open.data.filter((d) => !d.isNote)} payments={payments.map} total={payments.total} onChange={(map, total) => setPayments({ map, total })} />
      )}
      {message && <Alert kind={message.kind}>{message.text}</Alert>}
    </div>
  )
}
