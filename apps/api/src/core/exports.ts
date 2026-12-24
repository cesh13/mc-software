import { eq } from 'drizzle-orm'
import { EXPORT_MIME, reportDocSchema, reportFileName, type ReportStamp } from '@accounting/shared'
import { nowIso, type Db, type ExportsService, type ServiceContext } from '@accounting/shared/server'
import { coreEmpresaProfile, coreEmpresas, user } from '../db/schema.js'
import { renderPdf } from '../lib/exports/pdf.js'
import { renderXlsx } from '../lib/exports/xlsx.js'

// Letterhead data comes from the database, never from the caller.
function stampFor(db: Db, empresaId: string, userId: string): ReportStamp {
  const e = db.select({ name: coreEmpresas.name }).from(coreEmpresas).where(eq(coreEmpresas.id, empresaId)).get()
  const p = db.select().from(coreEmpresaProfile).where(eq(coreEmpresaProfile.empresaId, empresaId)).get()
  const u = db.select({ name: user.name }).from(user).where(eq(user.id, userId)).get()
  return { empresa: p?.legalName || e?.name || '', nit: p?.nit ?? '', nrc: p?.nrc ?? '', userName: u?.name ?? userId, at: nowIso() }
}

// Implementation of the `exports` contract.
export function exportsService(ctx: ServiceContext): ExportsService {
  return {
    async render(input, format) {
      const doc = reportDocSchema.parse(input)
      const stamp = stampFor(ctx.db, ctx.empresaId, ctx.userId)
      const bytes = format === 'pdf' ? await renderPdf(doc, stamp) : renderXlsx(doc, stamp)
      return { name: reportFileName(doc, format), mime: EXPORT_MIME[format], bytes }
    },
  }
}
