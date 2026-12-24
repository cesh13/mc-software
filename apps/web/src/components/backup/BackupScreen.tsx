'use client'

import { useState } from 'react'
import { DatabaseBackup } from 'lucide-react'
import { backupWarning, type Backup } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { BackupSettingsForm } from './BackupSettingsForm'
import { BackupTable } from './BackupTable'
import { RestoreDialog } from './RestoreDialog'
import { useBackups, useCreateBackup } from './use-backups'

// Respaldos: copies of the whole installation, their schedule, and going back to one of them.
export function BackupScreen() {
  const { can, loading } = usePermissions()
  const allowed = can('core.backup.manage')
  const { data, error, isLoading } = useBackups(allowed)
  const create = useCreateBackup()
  const [restoring, setRestoring] = useState<Backup | null>(null)

  if (loading || isLoading) return <Loading />
  if (!allowed) return <Alert kind="warning">No tiene acceso a esta opción.</Alert>
  if (error || !data) return <Alert>{errorMessage(error)}</Alert>

  const last = data.backups.find((b) => b.sameKey)
  const warning = backupWarning(
    { enabled: data.settings.enabled, lastAt: last?.at ?? null, lastError: data.lastError?.message ?? null }, new Date())
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader
        title="Respaldos" subtitle="Copias de seguridad de todas las empresas, con sus archivos adjuntos."
        actions={(
          <Button variant="primary" disabled={create.isPending} onClick={() => create.mutate()}>
            <DatabaseBackup size={14} /> {create.isPending ? 'Respaldando…' : 'Respaldar ahora'}
          </Button>
        )}
      />
      <div className="-mt-4 flex flex-col gap-2">
        {create.isSuccess && <Alert kind="success">Respaldo hecho y comprobado.</Alert>}
        {create.error && <Alert>{errorMessage(create.error)}</Alert>}
        {warning && !create.error && <Alert kind="warning">{warning}</Alert>}
        {data.sameDisk && (
          <Alert kind="warning">
            Los respaldos están en el mismo disco que los datos. Si ese disco se daña se pierden ambos: elija abajo una
            carpeta en otro disco o en una memoria USB.
          </Alert>
        )}
        <p className="text-sm text-gray-700">
          {last ? <>Último respaldo: <strong>{formatDateTime(last.at)}</strong>.</> : 'Todavía no hay respaldos.'}
          {' '}Carpeta en la PC servidor: <span className="break-all font-mono text-xs">{data.folder}</span>
        </p>
      </div>
      <section>
        <h2 className="mb-2 font-semibold text-gray-900">Respaldos guardados</h2>
        <BackupTable backups={data.backups} onRestore={setRestoring} />
      </section>
      <section>
        <h2 className="mb-2 font-semibold text-gray-900">Respaldo automático</h2>
        <BackupSettingsForm key={JSON.stringify(data.settings)} status={data} />
      </section>
      {restoring && <RestoreDialog backup={restoring} onClose={() => setRestoring(null)} />}
    </div>
  )
}
