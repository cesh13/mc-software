'use client'

import { useState } from 'react'
import { TAX_VOID_KINDS, type TaxEntry, type TaxVoidKind } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { TAX_API, useTaxMutation } from './use-tax'

type Props = { open: boolean; entry: TaxEntry; onClose: () => void; onDone: () => void }

export function VoidDialog({ open, entry, onClose, onDone }: Props) {
  const [kind, setKind] = useState<TaxVoidKind>('error')
  const [reason, setReason] = useState('')
  const run = useTaxMutation(() => apiFetch(`${TAX_API}/entries/${entry.id}/void`, { json: { kind, reason } }))
  const go = async () => {
    try { await run.mutateAsync(undefined); onDone() } catch { /* shown below */ }
  }
  return (
    <Dialog open={open} title={`Anular ${entry.number}`} onClose={onClose} footer={(
      <>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="danger" disabled={reason.trim().length < 3 || run.isPending} onClick={() => void go()}>Anular documento</Button>
      </>
    )}>
      <div className="flex flex-col gap-3">
        <Field label="Por qué se anula">
          <Select value={kind} onChange={(e) => setKind(e.target.value as TaxVoidKind)}>
            {Object.entries(TAX_VOID_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Motivo"><Input value={reason} maxLength={250} autoFocus onChange={(e) => setReason(e.target.value)} /></Field>
        <p className="text-sm text-gray-600">El documento sale del libro, pero queda guardado con su motivo.</p>
        {run.error != null && <Alert>{errorMessage(run.error)}</Alert>}
      </div>
    </Dialog>
  )
}
