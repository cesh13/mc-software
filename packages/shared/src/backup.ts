// Backup contracts (docs/sistema/respaldos.md). Browser-safe.
import { z } from 'zod'

export const BACKUP_KINDS = ['auto', 'manual', 'restauracion', 'migracion'] as const
export type BackupKind = (typeof BACKUP_KINDS)[number]
export const BACKUP_KIND_LABELS: Record<BackupKind, string> = {
  auto: 'Automático',
  manual: 'Hecho a mano',
  restauracion: 'Antes de restaurar',
  migracion: 'Antes de importar',
}

export type Backup = {
  id: string               // file name without extension: 'MC-20261224-120000'
  at: string
  kind: BackupKind
  by: string | null        // name of who asked for it; null when automatic
  size: number             // bytes of the database copy
  files: number            // attachments that existed at that moment
  appVersion: string | null
  // False when it was encrypted with another installation's key: it cannot be opened here.
  sameKey: boolean
}

export const backupSettingsInput = z.object({
  enabled: z.boolean(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escriba la hora como HH:MM.'),
  // Empty = the folder next to the data.
  folder: z.string().trim().max(400),
  keepDays: z.number().int().min(1, 'Conserve al menos un día.').max(3650),
  keepMonths: z.number().int().min(0).max(120),
})
export type BackupSettings = z.infer<typeof backupSettingsInput>

export const DEFAULT_BACKUP_SETTINGS: BackupSettings = { enabled: true, time: '12:00', folder: '', keepDays: 30, keepMonths: 12 }

export type BackupStatus = {
  settings: BackupSettings
  folder: string           // the one in use, already resolved
  defaultFolder: string
  // The copies are on the same disk as the data: a broken disk loses both.
  sameDisk: boolean
  running: boolean
  lastError: { at: string; message: string } | null
  backups: Backup[]        // newest first
}

// Days without a copy before the screens warn about it.
export const BACKUP_WARN_DAYS = 2

export type BackupHealth = { enabled: boolean; lastAt: string | null; lastError: string | null }

// Spanish warning for the owner, or null when the copies are up to date.
export function backupWarning(h: BackupHealth, now: Date): string | null {
  if (!h.enabled) return 'El respaldo automático está apagado.'
  if (h.lastError) return `El último respaldo falló: ${h.lastError}`
  if (h.lastAt && now.getTime() - Date.parse(h.lastAt) > BACKUP_WARN_DAYS * 86_400_000) {
    return `Hace más de ${BACKUP_WARN_DAYS} días que no se hace un respaldo.`
  }
  return null
}
