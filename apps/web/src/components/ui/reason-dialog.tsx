'use client'

import { useState, type ReactNode } from 'react'
import { errorMessage } from '@/lib/api'
import { Button } from './button'
import { Alert, Dialog } from './feedback'
import { Field, Input } from './form'

const MIN = 5

// Asks why before voiding a document. Closes only when it worked.
export function ReasonDialog(p: {
  title: string; note?: ReactNode; confirmLabel?: string; children?: ReactNode; onConfirm: (reason: string) => Promise<unknown>; onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await p.onConfirm(reason.trim())
      p.onClose()
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }
  return (
    <Dialog open title={p.title} onClose={p.onClose} footer={
      <>
        <Button onClick={p.onClose}>Cancelar (Esc)</Button>
        <Button variant="danger" disabled={busy || reason.trim().length < MIN} onClick={() => void submit()}>{busy ? 'Un momento…' : p.confirmLabel ?? 'Anular'}</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        {p.note && <div className="text-sm text-gray-700">{p.note}</div>}
        {p.children}
        <Field label="Motivo"><Input autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Field>
        {reason.trim().length < MIN && <p className="text-xs text-gray-500">Al menos {MIN} letras.</p>}
        {error != null && <Alert>{errorMessage(error)}</Alert>}
      </div>
    </Dialog>
  )
}

export function Item({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs uppercase tracking-wide text-gray-500">{label}</dt><dd>{children}</dd></div>
}
