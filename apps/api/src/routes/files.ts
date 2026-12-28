import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { FILE_MAX_BYTES, attachmentDef } from '@accounting/shared'
import { RuleError, hasPermission, type FilesService, type ModuleEnv } from '@accounting/shared/server'
import { filesService } from '../core/files.js'
import { attachment } from '../lib/download.js'
import { moduleContext, type PlatformDeps } from '../middleware/module-context.js'

// Attachments of any record whose module declared it in `attachments`.
//   GET  /api/files?entity=&entityId=   list          (view permission of the entity)
//   POST /api/files?entity=&entityId=   multipart, field `file`        (edit permission)
//   GET  /api/files/:id/content         download      (view)
//   POST /api/files/:id/void            remove        (edit)
export function createFilesRoute(deps: PlatformDeps) {
  const route = new Hono<ModuleEnv>()
  route.use('*', moduleContext(deps))

  const service = (c: Context<ModuleEnv>, db = c.get('db')): FilesService => {
    const user = c.get('user')
    return filesService({ db, empresaId: c.get('empresaId'), userId: user.id, role: user.role, audit: c.get('audit') })
  }
  const check = (c: Context<ModuleEnv>, entity: string, need: 'view' | 'edit') => {
    const def = attachmentDef(entity)
    if (!def) throw new RuleError('Este registro no admite adjuntos.', 400, 'attachments_unsupported')
    if (!hasPermission(c, def[need])) throw new RuleError('No tiene permiso para esta acción.', 403, 'forbidden')
  }
  const target = (c: Context<ModuleEnv>) => {
    const entity = c.req.query('entity') ?? ''
    const entityId = c.req.query('entityId') ?? ''
    if (!entity || !entityId || entityId.length > 100) throw new RuleError('Indique el registro.', 400, 'entity_required')
    return { entity, entityId }
  }
  const fileOf = (c: Context<ModuleEnv>, need: 'view' | 'edit') => {
    const file = service(c).get(c.req.param('id') ?? '')
    if (!file) throw new RuleError('El archivo no existe.', 404, 'file_not_found')
    check(c, file.entity, need)
    return file
  }

  route.get('/', (c) => {
    const { entity, entityId } = target(c)
    check(c, entity, 'view')
    return c.json(service(c).list(entity, entityId))
  })

  const tooLarge = () => { throw new RuleError(`El archivo pasa de ${FILE_MAX_BYTES / 1024 / 1024} MB.`, 400, 'file_too_large') }
  route.post('/', bodyLimit({ maxSize: FILE_MAX_BYTES + 64 * 1024, onError: tooLarge }), async (c) => {
    const { entity, entityId } = target(c)
    check(c, entity, 'edit')
    const file = (await c.req.parseBody())['file']
    if (!(file instanceof File)) throw new RuleError('Elija un archivo.', 400, 'file_required')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const saved = c.get('db').transaction((tx) => service(c, tx).save({ entity, entityId, name: file.name, bytes }))
    return c.json(saved, 201)
  })

  route.get('/:id/content', (c) => {
    const { id } = fileOf(c, 'view')
    const { file, bytes } = service(c).read(id)
    return attachment({ name: file.name, mime: file.mime, bytes })
  })

  route.post('/:id/void', (c) => {
    const { id } = fileOf(c, 'edit')
    c.get('db').transaction((tx) => service(c, tx).void(id))
    return c.json({ ok: true })
  })

  return route
}
