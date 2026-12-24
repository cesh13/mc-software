import { and, eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import type { DteIssued, DteIssueRequest, DteRef } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { dteDocuments as d } from '../schema.js'
import { auditIn, environmentOf, localNow, profileOf, sha256, type Ctx } from '../lib/context.js'
import { buildDte, type Related } from './build.js'
import { establishment, nextControlNo, openContingency } from './establishments.js'

export type DteDoc = typeof d.$inferSelect

export function findDoc(ctx: Ctx, ref: DteRef): DteDoc | null {
  return ctx.db.select().from(d)
    .where(and(eq(d.empresaId, ctx.empresaId), eq(d.source, ref.source), eq(d.sourceRef, ref.sourceRef))).get() ?? null
}
export function requireDoc(ctx: Ctx, ref: DteRef): DteDoc {
  const doc = findDoc(ctx, ref)
  if (!doc) throw new RuleError('El documento no tiene factura electrónica.', 404, 'dte_not_found')
  return doc
}

// The document a note corrects must already be valid for Hacienda.
function relatedOf(ctx: Ctx, req: DteIssueRequest): Related | null {
  if (req.type !== '05' && req.type !== '06') return null
  const doc = req.related && findDoc(ctx, req.related)
  if (!doc) throw new RuleError('La nota debe corregir un documento electrónico.', 409, 'related_missing')
  if (doc.state !== 'aceptado') {
    throw new RuleError('El documento que se corrige todavía no ha sido aceptado por Hacienda.', 409, 'related_not_accepted')
  }
  return { type: doc.type, generationCode: doc.generationCode, date: doc.issueDate }
}

const hashOf = (req: DteIssueRequest) => sha256(JSON.stringify({ ...req, time: null }))

// Inside the issuer's transaction, without network. If anything later fails, the
// control number is not used.
export function issue(ctx: Ctx, req: DteIssueRequest): DteIssued {
  const hash = hashOf(req)
  const existing = findDoc(ctx, req)
  if (existing) {
    if (existing.requestHash !== hash) throw new RuleError('El documento ya tiene factura electrónica con otros datos.', 409, 'already_issued')
    return { dteDocumentId: existing.id, controlNo: existing.controlNo, generationCode: existing.generationCode }
  }
  const est = establishment(ctx, req.establishmentId)
  if (!est.isActive) throw new RuleError(`El establecimiento ${est.name} está inactivo.`, 409, 'establishment_inactive')
  const env = environmentOf(ctx)
  if (env !== 'simulado' && req.date !== localNow().date) {
    throw new RuleError('Los documentos electrónicos se emiten con la fecha de hoy.', 409, 'dte_date')
  }
  const related = relatedOf(ctx, req)
  const contingency = openContingency(ctx, est.id)
  const controlNo = nextControlNo(ctx, env, est, req.type, req.date)
  const generationCode = randomUUID().toUpperCase()
  const json = buildDte(req, {
    ambiente: env === 'produccion' ? '01' : '00', controlNo, generationCode,
    contingency: contingency && { type: Number(contingency.type), reason: contingency.reason || null },
  }, { profile: profileOf(ctx), code: est.code, pos: est.pos, phone: est.phone, address: est.address }, related)
  const id = newId()
  const now = nowIso()
  ctx.db.insert(d).values({
    id, empresaId: ctx.empresaId, source: req.source, sourceRef: req.sourceRef, type: req.type, environment: env,
    establishmentId: est.id, controlNo, generationCode, issueDate: req.date, issueYear: req.date.slice(0, 4), issueTime: req.time, receptorName: req.receptor?.name ?? null,
    total: req.summary.total, vat: req.summary.vat, state: contingency ? 'contingencia' : 'pendiente', requestHash: hash, json: JSON.stringify(json),
    contingencyId: contingency?.id ?? null, nextAttemptAt: contingency ? null : now, createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  auditIn(ctx, 'emitir', 'dte', id, { type: req.type, controlNo, generationCode, environment: env, contingency: !!contingency })
  return { dteDocumentId: id, controlNo, generationCode }
}

// Rejected by Hacienda: same numbers, date and amounts, with the data corrected.
export function replace(ctx: Ctx, req: DteIssueRequest): DteIssued {
  const doc = requireDoc(ctx, req)
  if (doc.state !== 'rechazado') throw new RuleError('Solo se corrige un documento rechazado por Hacienda.', 409, 'dte_not_rejected')
  if (doc.total !== req.summary.total || doc.vat !== req.summary.vat || doc.type !== req.type || doc.issueDate !== req.date) {
    throw new RuleError('La corrección no puede cambiar el tipo, la fecha ni los montos. Anule el documento y emita otro.', 409, 'dte_replace_amounts')
  }
  const { ambiente, tipoContingencia, motivoContin } = (JSON.parse(doc.json) as { identificacion: { ambiente: '00' | '01'; tipoContingencia: number | null; motivoContin: string | null } }).identificacion
  const est = establishment(ctx, doc.establishmentId)
  const json = buildDte({ ...req, time: doc.issueTime }, {
    ambiente, controlNo: doc.controlNo, generationCode: doc.generationCode,
    contingency: tipoContingencia ? { type: tipoContingencia, reason: motivoContin } : null,
  }, { profile: profileOf(ctx), code: est.code, pos: est.pos, phone: est.phone, address: est.address }, relatedOf(ctx, req))
  const now = nowIso()
  ctx.db.update(d).set({
    json: JSON.stringify(json), requestHash: hashOf(req), signed: null, state: 'pendiente', receptorName: req.receptor?.name ?? null,
    rejectCode: null, rejectMessage: null, nextAttemptAt: now, updatedAt: now,
  }).where(eq(d.id, doc.id)).run()
  auditIn(ctx, 'corregir', 'dte', doc.id, { controlNo: doc.controlNo, rejection: doc.rejectMessage })
  return { dteDocumentId: doc.id, controlNo: doc.controlNo, generationCode: doc.generationCode }
}

export function discard(ctx: Ctx, ref: DteRef, reason: string): void {
  const doc = requireDoc(ctx, ref)
  if (doc.state === 'descartado') return
  if (doc.state === 'enviado') {
    throw new RuleError('El documento está en trámite con Hacienda. Consulte su estado antes de anularlo.', 409, 'dte_in_progress')
  }
  // In contingency the customer already has it: it must be reported, then invalidated.
  if (!['pendiente', 'firmado', 'rechazado'].includes(doc.state)) {
    throw new RuleError('El documento ya fue entregado o aceptado; no se puede descartar.', 409, 'dte_not_discardable')
  }
  ctx.db.update(d).set({ state: 'descartado', nextAttemptAt: null, updatedAt: nowIso() }).where(eq(d.id, doc.id)).run()
  auditIn(ctx, 'descartar', 'dte', doc.id, { reason, controlNo: doc.controlNo })
}
