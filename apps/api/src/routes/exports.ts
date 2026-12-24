import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { EXPORT_FORMATS, reportDocSchema, type ExportFormat } from '@accounting/shared'
import { RuleError, type ModuleEnv } from '@accounting/shared/server'
import { exportsService } from '../core/exports.js'
import { attachment } from '../lib/download.js'
import { moduleContext, type PlatformDeps } from '../middleware/module-context.js'

const MAX_BODY = 60 * 1024 * 1024

// POST /api/exports/:format (pdf | xlsx) with a ReportDoc: returns the file.
// It only lays out data the caller already has, so it needs access to the
// empresa and nothing else; each screen shows the buttons by its own permission.
export function createExportsRoute(deps: PlatformDeps) {
  const route = new Hono<ModuleEnv>()
  route.use('*', moduleContext(deps))
  route.use('*', bodyLimit({
    maxSize: MAX_BODY,
    onError: () => { throw new RuleError('El reporte es demasiado grande para exportarlo; reduzca el rango.', 400, 'export_too_large') },
  }))

  route.post('/:format', async (c) => {
    const format = c.req.param('format') as ExportFormat
    if (!EXPORT_FORMATS.includes(format)) throw new RuleError('Formato no disponible.', 404, 'export_format')
    const doc = reportDocSchema.parse(await c.req.json())
    const user = c.get('user')
    const audit = c.get('audit')
    const file = await exportsService({
      db: c.get('db'), empresaId: c.get('empresaId'), userId: user.id, role: user.role, audit,
    }).render(doc, format)
    audit({
      module: 'core', action: 'exportar', entity: 'reporte',
      detail: { title: doc.title, subtitle: doc.subtitle, format, rows: doc.sections.reduce((n, s) => n + s.rows.length, 0) },
    })
    return attachment(file)
  })

  return route
}
