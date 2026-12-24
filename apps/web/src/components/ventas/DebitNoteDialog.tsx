'use client'

import { useRef, useState } from 'react'
import { isZeroMoney, LINE_TAX_LABELS, LINE_TAXES, type LineTax, type SaleDocument } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { todayIso } from '@/components/inventario/format'
import { SALES, useSeries } from './use-sales'

// Nota de débito: an extra charge on a crédito fiscal. No products, as in the old screen.
export function DebitNoteDialog({ doc, onClose, onSaved }: { doc: SaleDocument; onClose: () => void; onSaved: (id: string) => void }) {
  const series = useSeries(['ND'])
  const clientRef = useRef(crypto.randomUUID())
  const [f, setF] = useState({ seriesId: '', date: todayIso(), description: '', amount: '0.00', tax: 'gravado' as LineTax })
  const [localError, setLocalError] = useState<string | null>(null)
  const save = useApiMutation((json: unknown) => apiFetch<SaleDocument>(`${SALES}/documents/debit-notes`, { json }))
  const seriesId = f.seriesId || series.data?.[0]?.id || ''

  async function submit() {
    if (save.isPending) return
    if (!seriesId) return setLocalError('Cree una serie de notas de débito en Facturación › Series.')
    if (isZeroMoney(f.amount)) return setLocalError('Escriba el monto.')
    setLocalError(null)
    try {
      const lines = [{ description: f.description, amount: f.amount, tax: f.tax }]
      onSaved((await save.mutateAsync({ seriesId, date: f.date, originalId: doc.id, clientRef: clientRef.current, lines })).id)
      onClose()
    } catch {
      // Shown below.
    }
  }
  return (
    <Dialog open title={`Nota de débito a ${doc.number}`} onClose={onClose} footer={
      <><Button onClick={onClose}>Cancelar (Esc)</Button><Button variant="primary" disabled={save.isPending} onClick={() => void submit()}>{save.isPending ? 'Grabando…' : 'Emitir nota de débito'}</Button></>
    }>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Serie"><Select value={seriesId} onChange={(e) => setF({ ...f, seriesId: e.target.value })}>{(series.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}</Select></Field>
        <Field label="Fecha"><DateInput value={f.date} onChange={(date) => setF({ ...f, date })} /></Field>
        <Field label="Concepto" className="col-span-2"><Input autoFocus value={f.description} maxLength={500} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Monto sin IVA"><MoneyInput value={f.amount} onChange={(amount) => setF({ ...f, amount })} /></Field>
        <Field label="Impuesto"><Select value={f.tax} onChange={(e) => setF({ ...f, tax: e.target.value as LineTax })}>{LINE_TAXES.map((t) => <option key={t} value={t}>{LINE_TAX_LABELS[t]}</option>)}</Select></Field>
        {(localError || save.error != null) && <div className="col-span-2"><Alert>{localError ?? errorMessage(save.error)}</Alert></div>}
      </div>
    </Dialog>
  )
}
