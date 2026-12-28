'use client'

import { useState } from 'react'
import type { Backup } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { useRestoreBackup } from './use-backups'

const WORD = 'RESTAURAR'

// Going back to a copy affects everybody, so it asks for a typed word.
export function RestoreDialog({ backup, onClose }: { backup: Backup; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const restore = useRestoreBackup()
  const busy = restore.isPending
  // A full load, not a route change: nothing cached from the previous data may remain.
  const toLogin = () => window.location.assign('/login')

  return (
    <Dialog
      open title="Restaurar un respaldo" onClose={() => !busy && !restore.isSuccess && onClose()}
      footer={restore.isSuccess
        ? <Button variant="primary" onClick={toLogin}>Iniciar sesión</Button>
        : (
          <>
            <Button disabled={busy} onClick={onClose}>Cancelar</Button>
            <Button variant="danger" disabled={busy || typed.trim().toUpperCase() !== WORD} onClick={() => restore.mutate(backup.id)}>
              {busy ? 'Restaurando…' : 'Restaurar'}
            </Button>
          </>
        )}
    >
      <div className="flex flex-col gap-3 text-sm text-gray-700">
        {restore.isSuccess ? (
          <Alert kind="success">El sistema volvió a los datos del {formatDateTime(backup.at)}. Inicie sesión de nuevo.</Alert>
        ) : busy ? (
          <Alert kind="info">Se está restaurando y el servidor volverá a iniciar. No cierre esta ventana ni apague la PC servidor.</Alert>
        ) : (
          <>
            <p>Todas las empresas volverán a como estaban el <strong>{formatDateTime(backup.at)}</strong>.</p>
            <ul className="list-disc pl-5">
              <li>Lo registrado después de esa fecha dejará de verse.</li>
              <li>Antes se guarda un respaldo de lo que hay ahora, por si necesita regresar.</li>
              <li>El sistema se reinicia y todos los usuarios deben entrar de nuevo. Pídales que terminen lo que estén haciendo.</li>
            </ul>
            <Field label={`Escriba ${WORD} para confirmar`}>
              <Input value={typed} autoFocus autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
            </Field>
          </>
        )}
        {restore.error && <Alert>{errorMessage(restore.error)}</Alert>}
      </div>
    </Dialog>
  )
}
