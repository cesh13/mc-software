import { renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type Database from 'better-sqlite3-multiple-ciphers'
import {
  backupSettingsInput, type Backup, type BackupHealth, type BackupKind, type BackupSettings, type BackupStatus,
} from '@accounting/shared'
import { RuleError, nowIso, type Db } from '@accounting/shared/server'
import { writeAudit } from '../audit.js'
import { setMaintenance } from '../maintenance.js'
import {
  ID_RE, assertWritable, dbFile, onSameDisk, readCards, removeBackup, removePartial, sha256File, syncFiles, writeCard,
  type BackupCard,
} from './folder.js'
import { keyFingerprint, openEncrypted } from './open.js'
import { backupId, expired, isDue } from './schedule.js'
import { stageCopy } from './stage.js'
import { createBackupState, explainDiskError as explain } from './state.js'
import { pendingDb, requestFile, resetRestoreDir, type RestoreRequest } from './swap.js'

type Who = { id: string; name: string }
export type BackupDeps = {
  db: () => Db
  dataDir: () => string
  // Key of the database; null only for the unencrypted ones of the tests.
  key: string | null
  // Closes and starts the server again, to put a restored database in place.
  restart: () => void
}
export type BackupService = ReturnType<typeof createBackupService>

const rawOf = (db: Db): Database.Database => (db as unknown as { $client: Database.Database }).$client

export function createBackupService(deps: BackupDeps) {
  const keyId = keyFingerprint(deps.key)
  let running = false

  const state = createBackupState(deps.db)
  const defaultFolder = (): string => path.join(deps.dataDir(), 'backups')
  const folder = (s = state.settings()): string => s.folder || defaultFolder()
  const toBackup = ({ sha256: _s, keyId: k, ...card }: BackupCard): Backup => ({ ...card, sameKey: k === keyId })
  const mine = (dir: string): BackupCard[] => readCards(dir).filter((c) => c.keyId === keyId)

  async function exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (running) throw new RuleError('Ya hay un respaldo o una restauración en curso; espere a que termine.', 409, 'backup_running')
    running = true
    try {
      return await work()
    } finally {
      running = false
    }
  }

  async function write(kind: BackupKind, by: Who | null): Promise<Backup> {
    const s = state.settings()
    const dir = folder(s)
    try {
      assertWritable(dir)
      removePartial(dir)
      const at = nowIso()
      const taken = new Set(readCards(dir).map((c) => c.id))
      let id = backupId(at)
      for (let n = 2; taken.has(id); n++) id = `${backupId(at)}-${n}`
      const tmp = `${dbFile(dir, id)}.tmp`
      // Consistent copy of the live database, compacted and with the same encryption.
      rawOf(deps.db()).prepare('vacuum into ?').run(tmp)
      const copy = openEncrypted(tmp, deps.key, { readonly: true })
      try {
        if (copy.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('La copia salió dañada; revise el disco.')
      } finally {
        copy.close()
      }
      // Attachments after the database: every one the copy mentions already exists.
      const files = await syncFiles(path.join(deps.dataDir(), 'files'), path.join(dir, 'files'))
      const sha256 = await sha256File(tmp)
      renameSync(tmp, dbFile(dir, id))
      const card: BackupCard = {
        id, at, kind, by: by?.name ?? null, size: statSync(dbFile(dir, id)).size, files,
        appVersion: process.env.MC_APP_VERSION ?? null, sha256, keyId,
      }
      writeCard(dir, card)
      const old = expired(mine(dir).map(toBackup), s, new Date(at))
      for (const b of old) removeBackup(dir, b.id)
      deps.db().transaction((tx) => {
        state.saveError(tx, null)
        writeAudit(tx, { userId: by?.id ?? 'sistema', empresaId: null }, {
          module: 'core', action: 'respaldar', entity: 'backup', entityId: id,
          detail: { kind, folder: dir, size: card.size, files, removed: old.map((b) => b.id) },
        })
      })
      return toBackup(card)
    } catch (err) {
      const message = explain(err)
      console.error('[backup]', err)
      state.saveError(deps.db(), message)
      throw new RuleError(`No se pudo hacer el respaldo. ${message}`, 409, 'backup_failed')
    }
  }

  return {
    status(): BackupStatus {
      const s = state.settings()
      return {
        settings: s, folder: folder(s), defaultFolder: defaultFolder(), sameDisk: onSameDisk(deps.dataDir(), folder(s)),
        running, lastError: state.lastError(), backups: readCards(folder(s)).map(toBackup),
      }
    },

    health(): BackupHealth {
      return { enabled: state.settings().enabled, lastAt: mine(folder())[0]?.at ?? null, lastError: state.lastError()?.message ?? null }
    },

    create: (kind: BackupKind, by: Who | null): Promise<Backup> => exclusive(() => write(kind, by)),

    // One step of the daily schedule. Returns the copy when one was due.
    async tick(now = new Date()): Promise<Backup | null> {
      if (running) return null
      const s = state.settings()
      const lastAuto = mine(folder(s)).find((c) => c.kind === 'auto')?.at ?? null
      if (!isDue(s, lastAuto, state.lastError()?.at ?? null, now)) return null
      return exclusive(() => write('auto', null)).catch(() => null)
    },

    saveSettings(input: unknown, by: Who): BackupSettings {
      const next = backupSettingsInput.parse(input)
      if (next.folder) {
        if (!path.isAbsolute(next.folder)) {
          throw new RuleError('Escriba la ruta completa de la carpeta, por ejemplo D:\\Respaldos.', 400, 'backup_folder')
        }
        try {
          assertWritable(next.folder)
        } catch (err) {
          throw new RuleError(`No se puede usar esa carpeta. ${explain(err)}`, 400, 'backup_folder')
        }
      }
      deps.db().transaction((tx) => {
        writeAudit(tx, { userId: by.id, empresaId: null }, {
          module: 'core', action: 'configurar-respaldo', entity: 'backup', detail: { before: state.settings(), after: next },
        })
        state.saveSettings(tx, next)
        state.saveError(tx, null)
      })
      return next
    },

    // Leaves the chosen copy ready and restarts the server, which puts it in place (swap.ts).
    restore: (id: string, by: Who): Promise<void> => exclusive(async () => {
      const dir = folder()
      const card = ID_RE.test(id) ? readCards(dir).find((c) => c.id === id) : undefined
      if (!card) throw new RuleError('El respaldo no existe.', 404, 'backup_not_found')
      const dataDir = deps.dataDir()
      setMaintenance('Se está restaurando un respaldo. Espere a que el sistema vuelva a iniciar.')
      try {
        resetRestoreDir(dataDir)
        // Staged first: the retention of the safety copy could remove the chosen one.
        await stageCopy({ card, folder: dir, target: pendingDb(dataDir), key: deps.key, live: rawOf(deps.db()) })
        await syncFiles(path.join(dir, 'files'), path.join(dataDir, 'files'))
        await write('restauracion', by)
        const request: RestoreRequest = { backupId: id, backupAt: card.at, userId: by.id, settings: state.settings() }
        writeFileSync(requestFile(dataDir), JSON.stringify(request), { flush: true })
      } catch (err) {
        rmSync(pendingDb(dataDir), { force: true })
        setMaintenance(null)
        throw err
      }
      deps.restart()
    }),

    // After a start with a restored database, already migrated.
    finishRestore(request: RestoreRequest): void {
      deps.db().transaction((tx) => {
        // Sessions that were open when the copy was made must not come back to life.
        rawOf(deps.db()).prepare('delete from session').run()
        state.saveSettings(tx, request.settings)
        state.saveError(tx, null)
        writeAudit(tx, { userId: request.userId, empresaId: null }, {
          module: 'core', action: 'restaurar-respaldo', entity: 'backup', entityId: request.backupId, detail: { at: request.backupAt },
        })
      })
    },

    reportError: (message: string): void => state.saveError(deps.db(), message),
  }
}
