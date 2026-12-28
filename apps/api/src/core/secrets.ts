import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { nowIso, RuleError, type SecretsService, type ServiceContext } from '@accounting/shared/server'
import { coreSecrets as s } from '../db/schema.js'

let key: Buffer | null = null

// Derives the key of core_secrets from the database key, which lives in the
// operating system's credential store and never in the database or on disk.
export function initSecrets(masterKey: string): void {
  key = Buffer.from(hkdfSync('sha256', masterKey, 'mc-software', 'core-secrets-v1', 32))
}

function secretKey(): Buffer {
  if (!key) throw new Error('secrets: initSecrets() was not called')
  return key
}

// Ties a value to its row: copied to another empresa or name it does not decrypt.
const aad = (empresaId: string, name: string) => Buffer.from(`${empresaId}|${name}`)

function encrypt(empresaId: string, name: string, value: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', secretKey(), iv).setAAD(aad(empresaId, name))
  const data = Buffer.concat([c.update(value, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.')
}

function decrypt(empresaId: string, name: string, stored: string): string {
  const [iv, tag, data] = stored.split('.').map((p) => Buffer.from(p, 'base64'))
  try {
    const d = createDecipheriv('aes-256-gcm', secretKey(), iv!).setAAD(aad(empresaId, name)).setAuthTag(tag!)
    return Buffer.concat([d.update(data!), d.final()]).toString('utf8')
  } catch {
    // Restored on another computer: its credential store has another key.
    throw new RuleError('Las credenciales guardadas no se pueden leer en este equipo. Vuelva a cargarlas.', 409, 'secret_unreadable')
  }
}

// Implementation of the `secrets` contract. Changes are audited without the value.
export function secretsService(ctx: ServiceContext): SecretsService {
  const row = (name: string) =>
    ctx.db.select().from(s).where(and(eq(s.empresaId, ctx.empresaId), eq(s.name, name))).get()
  return {
    set(name, value) {
      const values = { value: encrypt(ctx.empresaId, name, value), updatedBy: ctx.userId, updatedAt: nowIso() }
      const existed = !!row(name)
      ctx.db.insert(s).values({ empresaId: ctx.empresaId, name, ...values })
        .onConflictDoUpdate({ target: [s.empresaId, s.name], set: values }).run()
      ctx.audit({ module: 'core', action: existed ? 'reemplazar' : 'cargar', entity: 'secreto', entityId: name }, ctx.db)
    },
    get(name) {
      const r = row(name)
      return r ? decrypt(ctx.empresaId, name, r.value) : null
    },
    has: (name) => !!row(name),
  }
}
