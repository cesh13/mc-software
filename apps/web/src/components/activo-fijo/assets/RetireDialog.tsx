'use client'

import { useState } from 'react'
import type { FaAsset } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { todayIso } from '@/components/inventario/format'
import { FA_API, useFaMutation } from '../use-fixed-assets'

export function RetireDialog({ asset, onClose }: { asset: FaAsset; onClose: () => void }) {
  const [date, setDate] = useState(todayIso())
  const [reason, setReason] = useState('')
  const retire = useFaMutation(() => apiFetch(`${FA_API}/assets/${asset.id}/retire`, { json: { date, reason } }))
  async function submit() {
    try {
      await retire.mutateAsync(undefined)
      onClose()
    } catch {
      // Shown below.
    }
  }
  return (
    <Dialog open title={`Retirar ${asset.code} - ${asset.name}`} onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancelar (Esc)</Button>
        <Button variant="danger" disabled={retire.isPending || !date || !reason.trim()} onClick={() => void submit()}>Retirar</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">
          El activo deja de depreciarse y sale de los reportes desde esa fecha. No se borra y se puede reactivar.
          La partida contable del retiro o de la venta se hace a mano en Contabilidad.
        </p>
        <Field label="Fecha de retiro"><DateInput value={date} onChange={setDate} /></Field>
        <Field label="Motivo del retiro"><Input autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Field>
        {retire.error != null && <Alert>{errorMessage(retire.error)}</Alert>}
      </div>
    </Dialog>
  )
}
