import type { Backup, BackupSettings } from '@accounting/shared'

// El Salvador is UTC-6 all year (no daylight saving).
const OFFSET_MS = -6 * 3_600_000
const DAY_MS = 86_400_000
const RETRY_MS = 30 * 60_000

const local = (iso: string | number): Date => new Date(new Date(iso).getTime() + OFFSET_MS)

// 'MC-AAAAMMDD-HHMMSS' in El Salvador time, so the file names read naturally.
export const backupId = (at: string): string =>
  `MC-${local(at).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}`

// Moment of the last daily slot that has already passed.
export function lastSlot(time: string, now: Date): number {
  const [h, m] = time.split(':').map(Number) as [number, number]
  const today = local(now.getTime())
  const slot = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), h, m) - OFFSET_MS
  return slot <= now.getTime() ? slot : slot - DAY_MS
}

// Due when the last slot has no automatic copy yet: a PC that was off at that
// time makes it as soon as it is back. A failure is retried after half an hour.
export function isDue(s: BackupSettings, lastAutoAt: string | null, lastErrorAt: string | null, now: Date): boolean {
  if (!s.enabled) return false
  if (lastAutoAt && Date.parse(lastAutoAt) >= lastSlot(s.time, now)) return false
  return !lastErrorAt || now.getTime() - Date.parse(lastErrorAt) >= RETRY_MS
}

// Copies past their time: everything from the last `keepDays` days stays, plus
// the newest of each of the last `keepMonths` months, plus the newest of all.
export function expired(backups: Backup[], s: Pick<BackupSettings, 'keepDays' | 'keepMonths'>, now: Date): Backup[] {
  const newestFirst = [...backups].sort((a, b) => b.at.localeCompare(a.at))
  const keep = new Set(newestFirst.slice(0, 1))
  const today = local(now.getTime())
  const oldestMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - s.keepMonths, 1)).toISOString().slice(0, 7)
  const months = new Set<string>()
  for (const b of newestFirst) {
    if (now.getTime() - Date.parse(b.at) < s.keepDays * DAY_MS) keep.add(b)
    const month = local(b.at).toISOString().slice(0, 7)
    if (month > oldestMonth && !months.has(month)) {
      months.add(month)
      keep.add(b)
    }
  }
  return newestFirst.filter((b) => !keep.has(b))
}
