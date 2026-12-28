'use client'

import { useState } from 'react'
import { apiFetch, errorMessage } from '@/lib/api'
import { useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { PasswordInput } from '@/components/ui/password-input'
import { DTE, type DteSetup } from './use-dte'

const NONE = { user: '', password: '', certificate: '', certificatePassword: '' }

// Write-only: the server says whether each value exists, never what it is.
export function CredentialsForm({ setup }: { setup: DteSetup }) {
  const [environment, setEnvironment] = useState<'pruebas' | 'produccion'>(setup.environment === 'produccion' ? 'produccion' : 'pruebas')
  const [f, setF] = useState(NONE)
  const [file, setFile] = useState('')
  const save = useApiMutation((json: unknown) => apiFetch(`${DTE}/credentials`, { method: 'PUT', json }))
  const stored = setup.credentials[environment]
  const hint = (k: keyof typeof NONE) => (stored[k] ? 'Ya está guardado. Escriba solo para cambiarlo.' : 'Falta.')
  const filled = Object.fromEntries(Object.entries(f).filter(([, v]) => v))
  const done = () => { setF(NONE); setFile('') }
  return (
    <section className="mt-6">
      <h2 className="mb-1 text-sm font-semibold">Credenciales de Hacienda</h2>
      <p className="mb-2 text-sm text-gray-600">Se guardan cifradas en el servidor y no se vuelven a mostrar. El ambiente simulado no las necesita.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Credenciales para" className="sm:col-span-2 sm:max-w-xs"><Select value={environment} onChange={(e) => { setEnvironment(e.target.value as typeof environment); done() }}><option value="pruebas">Pruebas de Hacienda</option><option value="produccion">Producción</option></Select></Field>
        <Field label="Usuario de la API" hint={hint('user')}><Input value={f.user} autoComplete="off" maxLength={100} onChange={(e) => setF({ ...f, user: e.target.value })} /></Field>
        <Field label="Contraseña de la API" hint={hint('password')}><PasswordInput value={f.password} autoComplete="new-password" onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Field label="Certificado de firma" hint={file || hint('certificate')}>
          <input key={file || 'none'} type="file" accept=".crt,.xml" className="text-sm" onChange={(e) => { const x = e.target.files?.[0]; if (x) void x.text().then((certificate) => { setF((cur) => ({ ...cur, certificate })); setFile(x.name) }) }} />
        </Field>
        <Field label="Contraseña del certificado" hint={hint('certificatePassword')}><PasswordInput value={f.certificatePassword} autoComplete="new-password" onChange={(e) => setF({ ...f, certificatePassword: e.target.value })} /></Field>
      </div>
      <Button className="mt-3" disabled={!Object.keys(filled).length || save.isPending} onClick={() => save.mutate({ environment, ...filled }, { onSuccess: done })}>Guardar credenciales</Button>
      {save.error != null && <div className="mt-2"><Alert>{errorMessage(save.error)}</Alert></div>}
      {save.isSuccess && !Object.keys(filled).length && <div className="mt-2"><Alert kind="success">Credenciales guardadas.</Alert></div>}
    </section>
  )
}
