'use client'

import Link from 'next/link'
import { backupWarning } from '@accounting/shared'
import { usePermissions } from '@/lib/permissions'
import { Alert } from '@/components/ui/feedback'
import { useBackups } from './use-backups'

// On Inicio, for whoever manages the backups: only when something is wrong.
export function BackupNotice() {
  const { can } = usePermissions()
  const { data } = useBackups(can('core.backup.manage'))
  if (!data) return null
  const lastAt = data.backups.find((b) => b.sameKey)?.at ?? null
  const text = backupWarning({ enabled: data.settings.enabled, lastAt, lastError: data.lastError?.message ?? null }, new Date())
  if (!text) return null
  return (
    <div className="mb-4">
      <Alert kind="warning">{text} <Link href="/respaldos" className="font-medium underline">Ver respaldos</Link></Alert>
    </div>
  )
}
