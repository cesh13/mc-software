'use client'

import { useRef, useState } from 'react'
import { CREDIT_REASON_LABELS, CREDIT_REASONS, type CreditReason, type SaleDocument, type SaleLine } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { formatCost, formatQty, parseQtyInput, todayIso } from '@/components/inventario/format'
import { SALES, useSeries } from './use-sales'

type Props = { doc: SaleDocument; onClose: () => void; onSaved: (id: string) => void }
type Draft = { quantity: string; unitPrice: string }

// Quantities have up to five decimals: subtracted as text through integers.
const units = (v: string) => { const [i, d = ''] = v.split('.'); return BigInt(i! + d.padEnd(5, '0').slice(0, 5)) }
const text = (n: bigint) => { const s = n.toString().padStart(6, '0'); return `${s.slice(0, -5)}.${s.slice(-5)}` }
const pending = (l: SaleLine) => text(units(l.quantity) - units(l.returnedQty ?? '0'))

// Nota de crédito ("Devoluciones"): what comes back, or how much the price goes down.
export function CreditNoteDialog({ doc, onClose, onSaved }: Props) {
  const series = useSeries(['NC'])
  const clientRef = useRef(crypto.randomUUID())
  const [h, setH] = useState({ seriesId: '', date: todayIso(), reason: 'devolucion' as CreditReason, notes: '' })
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [localError, setLocalError] = useState<string | null>(null)
  const save = useApiMutation((json: unknown) => apiFetch<SaleDocument>(`${SALES}/documents/credit-notes`, { json }))
  const rebate = h.reason === 'rebaja'
  const seriesId = h.seriesId || series.data?.[0]?.id || ''
  const draft = (id: string): Draft => drafts[id] ?? { quantity: '', unitPrice: '' }
  const set = (id: string, patch: Partial<Draft>) => setDrafts((cur) => ({ ...cur, [id]: { ...draft(id), ...patch } }))

  async function submit() {
    if (save.isPending) return
    if (!seriesId) return setLocalError('Cree una serie de notas de crédito en Facturación › Series.')
    const lines = []
    for (const l of doc.lines) {
      const d = draft(l.id)
      if (!d.quantity.trim()) continue
      const quantity = parseQtyInput(d.quantity)
      const unitPrice = d.unitPrice.trim() ? parseQtyInput(d.unitPrice) : undefined
      if (!quantity || unitPrice === null) return setLocalError(`${l.description}: cantidad o precio inválido.`)
      lines.push({ lineId: l.id, quantity, unitPrice })
    }
    if (!lines.length) return setLocalError('Escriba las unidades en al menos una línea.')
    setLocalError(null)
    try {
      onSaved((await save.mutateAsync({ ...h, seriesId, originalId: doc.id, clientRef: clientRef.current, lines })).id)
      onClose()
    } catch {
      // Shown below.
    }
  }

  return (
    <Dialog open wide title={`Nota de crédito aplicada a ${doc.number}`} onClose={onClose} footer={
      <><Button onClick={onClose}>Cancelar (Esc)</Button><Button variant="primary" disabled={save.isPending} onClick={() => void submit()}>{save.isPending ? 'Grabando…' : 'Emitir nota de crédito'}</Button></>
    }>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Tipo"><Select autoFocus value={h.reason} onChange={(e) => setH({ ...h, reason: e.target.value as CreditReason })}>{CREDIT_REASONS.map((r) => <option key={r} value={r}>{CREDIT_REASON_LABELS[r]}</option>)}</Select></Field>
          <Field label="Fecha"><DateInput value={h.date} onChange={(date) => setH({ ...h, date })} /></Field>
          <Field label="Serie"><Select value={seriesId} onChange={(e) => setH({ ...h, seriesId: e.target.value })}>{(series.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}</Select></Field>
        </div>
        <p className="text-sm text-gray-600">{rebate ? 'El producto no regresa. Escriba las unidades y cuánto se rebaja por cada una.' : 'El producto regresa al inventario al costo de la venta.'}</p>
        <Table aria-label="Líneas de la nota">
          <thead><tr><Th>Descripción</Th><Th className="w-24 text-right">Pendiente</Th><Th className="w-24 text-right">Precio</Th><Th className="w-28 text-right">{rebate ? 'Unidades' : 'Devoluc.'}</Th><Th className="w-28 text-right">{rebate ? 'Rebaja c/u' : 'Otro precio'}</Th></tr></thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.id}>
                <Td>{l.description}{l.lotNo && <span className="text-xs text-gray-500"> · lote {l.lotNo}</span>}</Td>
                <Td className="text-right tabular-nums">
                  <button className="text-blue-700 underline" title="Usar todo lo pendiente" onClick={() => set(l.id, { quantity: formatQty(rebate ? l.quantity : pending(l)).replace(/,/g, '') })}>{formatQty(rebate ? l.quantity : pending(l))}</button>
                </Td>
                <Td className="text-right tabular-nums">{formatCost(l.unitPrice)}</Td>
                <Td><Input value={draft(l.id).quantity} inputMode="decimal" className="text-right tabular-nums" aria-label={`Unidades de ${l.description}`} onChange={(e) => set(l.id, { quantity: e.target.value })} /></Td>
                <Td><Input value={draft(l.id).unitPrice} inputMode="decimal" className="text-right tabular-nums" aria-label={`Precio de ${l.description}`} onChange={(e) => set(l.id, { unitPrice: e.target.value })} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Field label="Observaciones"><Input value={h.notes} maxLength={500} onChange={(e) => setH({ ...h, notes: e.target.value })} /></Field>
        {(localError || save.error != null) && <Alert>{localError ?? errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  )
}
