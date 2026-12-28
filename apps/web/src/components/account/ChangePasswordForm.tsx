'use client'

import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { PASSWORD_MIN, PasswordInput } from '@/components/ui/password-input'

// Current password, new one twice. `onCancel` is absent when the change is mandatory.
export function ChangePasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const change = useMutation({
    mutationFn: () => apiFetch('/api/account/password', { json: { currentPassword: current, newPassword: next } }),
    onSuccess: onDone,
  })
  const mismatch = repeat !== '' && repeat !== next
  const invalid = !current || next.length < PASSWORD_MIN || repeat !== next

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!invalid && !change.isPending) change.mutate()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="Contraseña actual">
        <PasswordInput value={current} autoComplete="current-password" autoFocus onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="Contraseña nueva" hint={`Mínimo ${PASSWORD_MIN} caracteres. Una frase corta es más fácil de recordar.`}>
        <PasswordInput value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="Repita la contraseña nueva">
        <PasswordInput value={repeat} onChange={(e) => setRepeat(e.target.value)} />
      </Field>
      {mismatch && <p className="text-sm text-red-700">Las dos contraseñas nuevas no son iguales.</p>}
      {change.error && <Alert>{errorMessage(change.error)}</Alert>}
      <p className="text-xs text-gray-500">Se cerrará su sesión en las demás computadoras donde haya entrado.</p>
      <div className="flex justify-end gap-2">
        {onCancel && <Button onClick={onCancel}>Cancelar</Button>}
        <Button type="submit" variant="primary" disabled={invalid || change.isPending}>
          {change.isPending ? 'Guardando…' : 'Cambiar contraseña'}
        </Button>
      </div>
    </form>
  )
}
