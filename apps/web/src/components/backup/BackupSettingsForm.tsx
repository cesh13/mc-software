'use client'

import { useState } from 'react'
import type { BackupStatus } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { useSaveBackupSettings } from './use-backups'

const whole = (text: string): number => (/^\d+$/.test(text) ? Number(text) : NaN)

export function BackupSettingsForm({ status }: { status: BackupStatus }) {
  const s = status.settings
  const [enabled, setEnabled] = useState(s.enabled)
  const [time, setTime] = useState(s.time)
  const [folder, setFolder] = useState(s.folder)
  const [days, setDays] = useState(String(s.keepDays))
  const [months, setMonths] = useState(String(s.keepMonths))
  const save = useSaveBackupSettings()
  const next = { enabled, time, folder: folder.trim(), keepDays: whole(days), keepMonths: whole(months) }
  const changed = JSON.stringify(next) !== JSON.stringify(s)
  const valid = !!time && !Number.isNaN(next.keepDays) && !Number.isNaN(next.keepMonths)

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(next) }}>
      <Checkbox label="Hacer un respaldo todos los días" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
      <div className="flex flex-wrap gap-4">
        <Field label="Hora" className="w-36"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Días que se conservan" className="w-52"><Input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
        <Field label="Meses que se conservan" className="w-52"><Input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} /></Field>
      </div>
      <Field label="Carpeta de los respaldos" hint={`Vacía usa ${status.defaultFolder}`}>
        <Input className="font-mono" value={folder} placeholder="E:\Respaldos MC" onChange={(e) => setFolder(e.target.value)} />
      </Field>
      {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      <div><Button type="submit" variant="primary" disabled={!changed || !valid || save.isPending}>Grabar</Button></div>
    </form>
  )
}
