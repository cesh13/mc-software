'use client'

import { useState, type ReactNode } from 'react'
import { CHANGE_REASON_MIN } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'

// "Cambiar número": new number or code plus the reason that goes to the bitácora.
// Used for journal entries and for accounts.
export function ChangeCodeDialog({
  title, label, current, maxLength, digitsOnly, note, children, onSave, onClose,
}: {
  title: string
  label: string
  current: string
  maxLength: number
  digitsOnly?: boolean
  note: string
  children?: ReactNode
  // Rejects with the API error, shown in the dialog.
  onSave: (value: string, reason: string) => Promise<void>
  onClose: () => void
}) {
  const [value, setValue] = useState(current)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const ready = !busy && value.trim() !== '' && value.trim() !== current && reason.trim().length >= CHANGE_REASON_MIN

  async function save() {
    if (!ready) return
    setBusy(true)
    setError(null)
    try {
      await onSave(value.trim(), reason.trim())
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar (Esc)</Button>
          <Button variant="primary" disabled={!ready} onClick={() => void save()}>Cambiar</Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <p className="text-sm text-gray-600">{note}</p>
        <Field label={label} className="w-48">
          <Input
            autoFocus
            className="font-mono"
            value={value}
            maxLength={maxLength}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(digitsOnly ? e.target.value.replace(/\D/g, '') : e.target.value)}
          />
        </Field>
        {children}
        <Field label="Motivo" hint={`Obligatorio, al menos ${CHANGE_REASON_MIN} caracteres. Queda en la bitácora.`}>
          <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error != null && <Alert>{errorMessage(error)}</Alert>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  )
}
