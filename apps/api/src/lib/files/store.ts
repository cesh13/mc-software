import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

// Files on disk are AES-256-GCM encrypted, each with its own random key; the key
// is kept only in the (encrypted) database. Layout: iv (12) · tag (16) · content.
// A stored file is never modified, so a backup can copy it once.

export const sha256 = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex')

export function writeEncrypted(root: string, relative: string, bytes: Uint8Array): string {
  const key = randomBytes(32)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(bytes), cipher.final()])
  const target = path.join(root, relative)
  mkdirSync(path.dirname(target), { recursive: true })
  const tmp = `${target}.tmp`
  writeFileSync(tmp, Buffer.concat([iv, cipher.getAuthTag(), body]), { flush: true })
  renameSync(tmp, target)
  return key.toString('hex')
}

export function readEncrypted(root: string, relative: string, keyHex: string): Buffer {
  const raw = readFileSync(path.join(root, relative))
  const d = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), raw.subarray(0, 12))
  d.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([d.update(raw.subarray(28)), d.final()])
}
