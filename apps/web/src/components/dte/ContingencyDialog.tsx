'use client'

import { useState } from 'react'
import { CONTINGENCY_TYPES } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { DTE } from './use-dte'

type Cause = keyof typeof CONTINGENCY_TYPES

// Causes in Hacienda's own words (CAT-005).
export function ContingencyDialog(p: { title: string; path: string; initial?: { type: Cause; reason: string }; onClose: () => void }) {
  const [type, setType] = useState<Cause>(p.initial?.type ?? '3')
  const [reason, setReason] = useState(p.initial?.reason ?? '')
  const save = useApiMutation((json: unknown) => apiFetch(`${DTE}/${p.path}`, { json }))
  const blocked = save.isPending || (type === '5' && reason.trim().length < 5)
  return (
    <Dialog open title={p.title} onClose={p.onClose} footer={
      <><Button onClick={p.onClose}>Cancelar (Esc)</Button><Button variant="primary" disabled={blocked} onClick={() => save.mutate({ type, reason }, { onSuccess: p.onClose })}>{p.initial ? 'Corregir y reenviar' : 'Entrar en contingencia'}</Button></>
    }>
      <div className="flex flex-col gap-3">
        {!p.initial && <p className="text-sm text-gray-700">Úsela solo cuando no se puede enviar a Hacienda. Se sigue facturando y los documentos se envían al salir. Si solo tarda la respuesta no hace falta: el sistema reintenta solo.</p>}
        <Field label="Causa"><Select autoFocus value={type} onChange={(e) => setType(e.target.value as Cause)}>{Object.entries(CONTINGENCY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label={type === '5' ? 'Motivo (obligatorio)' : 'Detalle'}><Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>
        {save.error != null && <Alert>{errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  )
}
