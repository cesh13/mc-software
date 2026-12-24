import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { BackupSettings } from '@accounting/shared'

// A restore replaces the database file while nobody has it open, that is, when
// the server starts. Steps, each safe to repeat if the PC goes off half way:
//   request.json + pending.db   written by the running server, which then restarts
//   previous.db                 the database that was in use, moved aside
//   applied.json                the restored one is in place but has not started yet
// If the next start still finds applied.json, the restored database could not
// start and the previous one goes back.

export type RestoreRequest = {
  backupId: string
  backupAt: string
  userId: string
  // The backup settings in use now stay after the restore.
  settings: BackupSettings
}

const SUFFIXES = ['', '-wal', '-shm']
export const restoreDir = (dataDir: string): string => path.join(dataDir, 'restore')
export const pendingDb = (dataDir: string): string => path.join(restoreDir(dataDir), 'pending.db')
export const requestFile = (dataDir: string): string => path.join(restoreDir(dataDir), 'request.json')
const appliedFile = (dataDir: string): string => path.join(restoreDir(dataDir), 'applied.json')

function moveDatabase(from: string, to: string): void {
  for (const s of SUFFIXES) {
    rmSync(to + s, { force: true })
    if (existsSync(from + s)) renameSync(from + s, to + s)
  }
}

// Called before opening the database.
export function applyPendingRestore(dataDir: string): 'none' | 'applied' | 'reverted' {
  const main = path.join(dataDir, 'accounting.db')
  const previous = path.join(restoreDir(dataDir), 'previous.db')
  const pending = pendingDb(dataDir)
  if (existsSync(requestFile(dataDir))) {
    if (existsSync(pending)) {
      if (existsSync(main)) moveDatabase(main, previous)
      renameSync(pending, main)
    }
    renameSync(requestFile(dataDir), appliedFile(dataDir))
    return 'applied'
  }
  if (existsSync(appliedFile(dataDir))) {
    if (existsSync(previous)) moveDatabase(previous, main)
    rmSync(appliedFile(dataDir), { force: true })
    return 'reverted'
  }
  return 'none'
}

export function appliedRestore(dataDir: string): RestoreRequest | null {
  const file = appliedFile(dataDir)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as RestoreRequest) : null
}

export const settleRestore = (dataDir: string): void => rmSync(appliedFile(dataDir), { force: true })

export function resetRestoreDir(dataDir: string): void {
  mkdirSync(restoreDir(dataDir), { recursive: true })
  rmSync(requestFile(dataDir), { force: true })
  rmSync(pendingDb(dataDir), { force: true })
}
