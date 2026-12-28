import { copyFile } from 'node:fs/promises'
import type Database from 'better-sqlite3-multiple-ciphers'
import { RuleError } from '@accounting/shared/server'
import { dbFile, sha256File, type BackupCard } from './folder.js'
import { keyFingerprint, migrationCounts, openEncrypted } from './open.js'

// Copies a backup to `target` after checking that it is whole, was made with
// this installation's key and is not from a newer version of the program.
export async function stageCopy(o: {
  card: BackupCard; folder: string; target: string; key: string | null; live: Database.Database
}): Promise<void> {
  if (o.card.keyId !== keyFingerprint(o.key)) {
    throw new RuleError('Este respaldo se hizo con la clave de otra instalación y no se puede abrir aquí.', 409, 'backup_other_key')
  }
  const damaged = new RuleError('El respaldo está dañado; elija otro.', 409, 'backup_damaged')
  await copyFile(dbFile(o.folder, o.card.id), o.target)
  if ((await sha256File(o.target)) !== o.card.sha256) throw damaged
  const copy = openEncrypted(o.target, o.key, { readonly: true })
  try {
    if (copy.pragma('integrity_check', { simple: true }) !== 'ok') throw damaged
    const live = migrationCounts(o.live)
    for (const [table, n] of migrationCounts(copy)) {
      if (n > (live.get(table) ?? 0)) {
        throw new RuleError('Este respaldo es de una versión más nueva del programa. Actualice primero y vuelva a intentar.', 409, 'backup_newer')
      }
    }
  } finally {
    copy.close()
  }
}
