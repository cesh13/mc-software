import { eq } from 'drizzle-orm'
import { DEFAULT_BACKUP_SETTINGS, type BackupSettings, type BackupStatus } from '@accounting/shared'
import { nowIso, type Db } from '@accounting/shared/server'
import { settings } from '../../db/schema.js'

const SETTINGS_KEY = 'backup'
const ERROR_KEY = 'backupError'

// What the backups remember between runs, in the installation-wide settings table.
// The list of copies is not here: it is read from the folder.
export function createBackupState(db: () => Db) {
  const read = <T>(key: string): T | null => {
    const row = db().select().from(settings).where(eq(settings.key, key)).get()
    return row ? (JSON.parse(row.value) as T) : null
  }
  const save = (tx: Db, key: string, value: unknown): void => {
    const row = { value: JSON.stringify(value), updatedAt: nowIso() }
    tx.insert(settings).values({ key, ...row }).onConflictDoUpdate({ target: settings.key, set: row }).run()
  }
  return {
    settings: (): BackupSettings => ({ ...DEFAULT_BACKUP_SETTINGS, ...read<BackupSettings>(SETTINGS_KEY) }),
    saveSettings: (tx: Db, value: BackupSettings): void => save(tx, SETTINGS_KEY, value),
    lastError: (): BackupStatus['lastError'] => read(ERROR_KEY),
    saveError: (tx: Db, message: string | null): void => save(tx, ERROR_KEY, message && { at: nowIso(), message }),
  }
}

// Spanish text for the usual disk problems; the rest keeps its own message.
export function explainDiskError(err: unknown): string {
  const e = err as NodeJS.ErrnoException
  const code = e.code ?? ''
  if (code === 'ENOSPC' || code === 'SQLITE_FULL') return 'No hay espacio en el disco de los respaldos.'
  if (['EACCES', 'EPERM', 'EROFS'].includes(code)) return 'No hay permiso para escribir en la carpeta de respaldos.'
  if (['ENOENT', 'ENODEV', 'EIO', 'ENOTDIR', 'EEXIST'].includes(code) || code.startsWith('SQLITE_CANTOPEN')) {
    return 'No se encuentra la carpeta de respaldos. ¿Está conectado el disco?'
  }
  return e.message
}
