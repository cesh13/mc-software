'use client'

import { useEffect, useState } from 'react'
import { errorMessage } from '@/lib/api'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { useSettings } from '@/components/ui/settings-form'

type Person = { name: string; docType: string; docNumber: string }
const NONE: Person = { name: '', docType: '13', docNumber: '' }

// Hacienda asks who answers for each invalidation and contingency.
export function ResponsibleForm() {
  const { can } = usePermissions()
  const { value, save } = useSettings('dte')
  const stored = value<Person | null>('responsible')
  const [p, setP] = useState(NONE)
  useEffect(() => setP(stored ?? NONE), [stored])
  const ready = p.name.trim().length >= 5 && p.docNumber.trim().length >= 5
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-semibold">Responsable de invalidaciones y contingencias</h2>
      <fieldset disabled={!can('core.settings.manage')} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Nombre del responsable"><Input value={p.name} maxLength={100} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
        <Field label="Documento"><Select value={p.docType} onChange={(e) => setP({ ...p, docType: e.target.value })}><option value="13">DUI</option><option value="36">NIT</option><option value="02">Carné de residente</option><option value="03">Pasaporte</option></Select></Field>
        <Field label="No. de documento"><Input value={p.docNumber} maxLength={20} onChange={(e) => setP({ ...p, docNumber: e.target.value })} /></Field>
      </fieldset>
      {can('core.settings.manage') && <Button className="mt-3" disabled={!ready || save.isPending} onClick={() => save.mutate({ key: 'responsible', value: { name: p.name.trim(), docType: p.docType, docNumber: p.docNumber.trim() } })}>Grabar responsable</Button>}
      {save.error != null && <div className="mt-2"><Alert>{errorMessage(save.error)}</Alert></div>}
    </section>
  )
}
