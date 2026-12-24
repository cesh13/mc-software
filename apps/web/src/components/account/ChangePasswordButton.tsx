'use client'

import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { Alert, Dialog } from '@/components/ui/feedback'
import { ChangePasswordForm } from './ChangePasswordForm'

// Key icon of the top bar: changes the signed-in user's own password.
export function ChangePasswordButton() {
  const [state, setState] = useState<'closed' | 'form' | 'done'>('closed')
  const close = () => setState('closed')
  return (
    <>
      <button onClick={() => setState('form')} title="Cambiar mi contraseña" aria-label="Cambiar mi contraseña" className="rounded p-1.5 hover:bg-gray-100">
        <KeyRound size={16} />
      </button>
      <Dialog open={state !== 'closed'} title="Cambiar mi contraseña" onClose={close}>
        {state === 'done'
          ? <Alert kind="success">Su contraseña se cambió. Úsela la próxima vez que entre.</Alert>
          : <ChangePasswordForm onDone={() => setState('done')} onCancel={close} />}
      </Dialog>
    </>
  )
}
