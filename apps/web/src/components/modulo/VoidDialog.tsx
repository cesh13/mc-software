'use client'

import { useState } from 'react'
import { ApiError, apiFetch, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { todayIso } from '@/components/inventario/format'
import { useModuleMutation } from './use-module'

// Voids a document with its reason. When its month is closed the server asks
// for a date, and only then the field appears.
export function VoidDialog(p: { url: string; label: string; explain: string; onClose: () => void; onDone?: () => void }) {
  const [reason, setReason] = useState('')
  const [date, setDate] = useState<string | null>(null)
  const act = useModuleMutation(() => apiFetch(p.url, { json: { reason, date } }))
  async function submit() {
    if (!reason.trim() || act.isPending) return
    try {
      await act.mutateAsync(undefined)
      p.onDone?.()
      p.onClose()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'void_date_required') setDate(todayIso())
    }
  }
  return (
    <Dialog open title={`Anular ${p.label}`} onClose={p.onClose} footer={
      <>
        <Button onClick={p.onClose}>Cancelar (Esc)</Button>
        <Button variant="danger" disabled={act.isPending || !reason.trim() || date === ''} onClick={() => void submit()}>Anular</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">{p.explain}</p>
        <Field label="Motivo"><Input autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Field>
        {date !== null && (
          <Field label="Fecha de la anulación" hint="El mes del documento está cerrado: se crea una partida inversa con esta fecha.">
            <DateInput value={date} onChange={setDate} />
          </Field>
        )}
        {act.error != null && <Alert kind={date !== null && (act.error as ApiError).code === 'void_date_required' ? 'info' : 'error'}>{errorMessage(act.error)}</Alert>}
      </div>
    </Dialog>
  )
}
