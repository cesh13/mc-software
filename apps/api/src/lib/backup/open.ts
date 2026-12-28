import { createHash } from 'node:crypto'
import Database from 'better-sqlite3-multiple-ciphers'

// Opens a database file with the installation's key (null = not encrypted, only in tests).
export function openEncrypted(file: string, key: string | null, opts: Database.Options = {}): Database.Database {
  const db = new Database(file, opts)
  if (key) {
    // SQLCipher: the cipher must be chosen before giving the key.
    db.pragma("cipher = 'sqlcipher'")
    db.pragma(`key = "${key}"`)
  }
  return db
}

// Identifies the key without revealing it, to tell whose backup a file is.
export const keyFingerprint = (key: string | null): string =>
  createHash('sha256').update(`mc-backup:${key ?? ''}`).digest('hex').slice(0, 16)

// Migrations applied per tracking table ('__drizzle_migrations', '__drizzle_migrations_parties'…).
export function migrationCounts(db: Database.Database): Map<string, number> {
  const tables = db.prepare("select name from sqlite_master where type = 'table' and name like '\\_\\_drizzle\\_migrations%' escape '\\'")
    .all() as { name: string }[]
  return new Map(tables.map(({ name }) => [name, (db.prepare(`select count(*) as n from "${name}"`).get() as { n: number }).n]))
}
