'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiFetch, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { PASSWORD_MIN } from '@/components/ui/password-input'
import type { AdminUser } from './use-users'

// No 0/O, 1/l/I: this is read aloud or copied by hand.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'

export function temporaryPassword(): string {
  const out: string[] = []
  // Values past the last full cycle are dropped, so every letter is equally likely.
  const limit = 256 - (256 % LETTERS.length)
  while (out.length < 12) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < limit && out.length < 12) out.push(LETTERS[b % LETTERS.length]!)
  }
  return [0, 4, 8].map((i) => out.slice(i, i + 4).join('')).join('-')
}

// Sets a temporary password for another user, to hand over in person.
export function ResetPasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [password, setPassword] = useState(temporaryPassword)
  const [mustChange, setMustChange] = useState(true)
  const reset = useMutation({
    mutationFn: () => apiFetch(`/api/users/${user.id}/password`, { json: { password, mustChangePassword: mustChange } }),
  })
  return (
    <Dialog
      open title="Restablecer contraseña" onClose={onClose}
      footer={reset.isSuccess
        ? <Button variant="primary" onClick={onClose}>Cerrar</Button>
        : (
          <>
            <Button onClick={onClose}>Cancelar</Button>
            <Button variant="primary" disabled={password.length < PASSWORD_MIN || reset.isPending} onClick={() => reset.mutate()}>Restablecer</Button>
          </>
        )}
    >
      <div className="flex flex-col gap-3">
        {reset.isSuccess ? (
          <Alert kind="success">
            La contraseña de {user.name} ahora es <span className="select-all font-mono font-semibold">{password}</span>.
            Entréguesela en persona; no se vuelve a mostrar.
          </Alert>
        ) : (
          <>
            <p className="text-sm text-gray-700">
              Se asignará una contraseña nueva a <strong>{user.name}</strong> y se cerrarán sus sesiones abiertas.
            </p>
            <Field label="Contraseña temporal" hint={`Puede escribir otra; mínimo ${PASSWORD_MIN} caracteres.`}>
              <div className="flex gap-2">
                <Input className="font-mono" value={password} maxLength={128} autoComplete="off" autoFocus onChange={(e) => setPassword(e.target.value)} />
                <Button onClick={() => setPassword(temporaryPassword())}>Generar</Button>
              </div>
            </Field>
            <Checkbox label="Pedir que la cambie al entrar" checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} />
          </>
        )}
        {reset.error && <Alert>{errorMessage(reset.error)}</Alert>}
      </div>
    </Dialog>
  )
}
