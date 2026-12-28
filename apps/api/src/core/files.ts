import { and, asc, eq } from 'drizzle-orm'
import { FILE_MAX_BYTES, FILE_TYPES, fileExtension, type StoredFile } from '@accounting/shared'
import { RuleError, newId, nowIso, type FilesService, type ServiceContext } from '@accounting/shared/server'
import { coreFiles as f, user } from '../db/schema.js'
import { filesDir } from '../lib/data-dir.js'
import { readEncrypted, sha256, writeEncrypted } from '../lib/files/store.js'

// Last part of a path typed on any system, without control characters.
const cleanName = (name: string): string =>
  // eslint-disable-next-line no-control-regex
  (name.split(/[\\/]/).pop() ?? '').replace(/[\x00-\x1f"<>|:*?]/g, ' ').trim()

const columns = {
  id: f.id, entity: f.entity, entityId: f.entityId, name: f.name, mime: f.mime, size: f.size, sha256: f.sha256,
  createdBy: f.createdBy, createdByName: user.name, createdAt: f.createdAt,
}

// Implementation of the `files` contract over core_files and the files folder.
export function filesService(ctx: ServiceContext): FilesService {
  const mine = (id: string) => and(eq(f.id, id), eq(f.empresaId, ctx.empresaId), eq(f.isActive, true))
  const get = (id: string): StoredFile | null =>
    ctx.db.select(columns).from(f).leftJoin(user, eq(user.id, f.createdBy)).where(mine(id)).get() ?? null
  const require = (id: string): StoredFile => {
    const file = get(id)
    if (!file) throw new RuleError('El archivo no existe.', 404, 'file_not_found')
    return file
  }

  return {
    save({ entity, entityId, name, bytes }) {
      const clean = cleanName(name)
      const mime = FILE_TYPES[fileExtension(clean)]
      if (!mime) {
        throw new RuleError(`Tipo de archivo no permitido. Se aceptan: ${Object.keys(FILE_TYPES).join(', ')}.`, 400, 'file_type')
      }
      if (clean.length > 200) throw new RuleError('El nombre del archivo es demasiado largo.', 400, 'file_name')
      if (bytes.length === 0) throw new RuleError('El archivo está vacío.', 400, 'file_empty')
      if (bytes.length > FILE_MAX_BYTES) {
        throw new RuleError(`El archivo pasa de ${FILE_MAX_BYTES / 1024 / 1024} MB.`, 400, 'file_too_large')
      }
      const id = newId()
      const now = nowIso()
      const relative = [ctx.empresaId, now.slice(0, 4), `${id}.bin`].join('/')
      const fileKey = writeEncrypted(filesDir(), relative, bytes)
      ctx.db.insert(f).values({
        id, empresaId: ctx.empresaId, entity, entityId, name: clean, mime, size: bytes.length, sha256: sha256(bytes),
        path: relative, fileKey, createdBy: ctx.userId, createdAt: now,
      }).run()
      ctx.audit({ module: 'core', action: 'adjuntar', entity, entityId, detail: { fileId: id, name: clean, size: bytes.length } }, ctx.db)
      return require(id)
    },

    list: (entity, entityId) =>
      ctx.db.select(columns).from(f).leftJoin(user, eq(user.id, f.createdBy))
        .where(and(eq(f.empresaId, ctx.empresaId), eq(f.entity, entity), eq(f.entityId, entityId), eq(f.isActive, true)))
        .orderBy(asc(f.createdAt), asc(f.id)).all(),

    get,

    read(id) {
      const file = require(id)
      const at = ctx.db.select({ path: f.path, key: f.fileKey }).from(f).where(mine(id)).get()!
      let bytes: Buffer
      try {
        bytes = readEncrypted(filesDir(), at.path, at.key)
      } catch {
        throw new RuleError('El contenido del archivo no está en el servidor o está dañado.', 409, 'file_damaged')
      }
      if (sha256(bytes) !== file.sha256) throw new RuleError('El contenido del archivo está dañado.', 409, 'file_damaged')
      return { file, bytes }
    },

    void(id) {
      const file = require(id)
      ctx.db.update(f).set({ isActive: false, voidedBy: ctx.userId, voidedAt: nowIso() }).where(mine(id)).run()
      ctx.audit({
        module: 'core', action: 'quitar-adjunto', entity: file.entity, entityId: file.entityId, detail: { fileId: id, name: file.name },
      }, ctx.db)
    },
  }
}
