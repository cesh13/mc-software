import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, readdir, rename, stat } from 'node:fs/promises'
import path from 'node:path'
import type { Backup } from '@accounting/shared'

// A backup folder holds, for each copy, `<id>.db` (encrypted database) and
// `<id>.json` (its card), plus one `files/` with every attachment. Attachments
// are encrypted and never change, so each one is copied only once.

export type BackupCard = Omit<Backup, 'sameKey'> & { sha256: string; keyId: string }

export const ID_RE = /^MC-\d{8}-\d{6}(-\d+)?$/
export const dbFile = (folder: string, id: string): string => path.join(folder, `${id}.db`)
const cardFile = (folder: string, id: string): string => path.join(folder, `${id}.json`)

export function sha256File(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(file).on('data', (d) => hash.update(d)).on('error', reject).on('end', () => resolve(hash.digest('hex')))
  })
}

// Copies found in the folder, newest first. Damaged cards are ignored, and a
// folder out of reach (disk unplugged) has none: making a copy reports it.
export function readCards(folder: string): BackupCard[] {
  let found: string[]
  try {
    found = readdirSync(folder)
  } catch {
    return []
  }
  const cards: BackupCard[] = []
  for (const name of found) {
    const id = name.replace(/\.json$/, '')
    if (name === id || !ID_RE.test(id) || !existsSync(dbFile(folder, id))) continue
    try {
      const card = JSON.parse(readFileSync(cardFile(folder, id), 'utf8')) as BackupCard
      if (card.id === id && card.sha256 && card.keyId) cards.push(card)
    } catch {
      // unreadable card
    }
  }
  return cards.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
}

export const writeCard = (folder: string, card: BackupCard): void =>
  writeFileSync(cardFile(folder, card.id), JSON.stringify(card, null, 2), { flush: true })

export function removeBackup(folder: string, id: string): void {
  // The card first: without it the copy is no longer offered.
  rmSync(cardFile(folder, id), { force: true })
  rmSync(dbFile(folder, id), { force: true })
}

// Leftovers of a copy that was cut short.
export function removePartial(folder: string): void {
  for (const name of readdirSync(folder)) {
    if (/^MC-\d{8}-\d{6}(-\d+)?\.db\.tmp$/.test(name)) rmSync(path.join(folder, name), { force: true })
  }
}

// Creates the folder if needed and proves that it can be written.
export function assertWritable(folder: string): void {
  mkdirSync(folder, { recursive: true })
  const probe = path.join(folder, `.mc-prueba-${process.pid}`)
  writeFileSync(probe, 'x')
  rmSync(probe, { force: true })
}

// Whether both paths are on the same disk. Unknown counts as the same (the careful answer).
export function onSameDisk(a: string, b: string): boolean {
  const device = (p: string): number | null => {
    for (let at = path.resolve(p); ; at = path.dirname(at)) {
      if (existsSync(at)) return statSync(at).dev
      if (at === path.dirname(at)) return null
    }
  }
  try {
    const [x, y] = [device(a), device(b)]
    return x === null || y === null || x === y
  } catch {
    return true
  }
}

// Copies the attachments that `to` lacks. Returns how many `from` holds.
export async function syncFiles(from: string, to: string): Promise<number> {
  if (!existsSync(from)) return 0
  let count = 0
  for (const entry of await readdir(from, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.bin')) continue
    count++
    const source = path.join(entry.parentPath, entry.name)
    const target = path.join(to, path.relative(from, source))
    const have = await stat(target).catch(() => null)
    if (have && have.size === (await stat(source)).size) continue
    await mkdir(path.dirname(target), { recursive: true })
    await copyFile(source, `${target}.tmp`)
    await rename(`${target}.tmp`, target)
  }
  return count
}
