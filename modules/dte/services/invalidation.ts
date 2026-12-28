import { randomUUID } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import type { DteInvalidationRequest, DteRef } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { dteDocuments as d, dteInvalidations as v } from '../schema.js'
import { auditIn, inTx, localNow, profileOf, settingsOf, type Ctx } from '../lib/context.js'
import schema from '../schemas/invalidacion-schema-v3.json' with { type: 'json' }
import { assertSchema } from './build.js'
import { digits } from './build-parts.js'
import { clientFor } from './client.js'
import { invalidationDeadline } from './deadline.js'
import { logAttempt } from './delivery.js'
import { establishment } from './establishments.js'
import { findDoc, requireDoc, type DteDoc } from './issue.js'
import { signFor } from './sign.js'

type Responsible = { name: string; docType: string; docNumber: string }

export function deadlineOf(ctx: Ctx, doc: DteDoc): string | null {
  if (!doc.acceptedAt) return null
  const s = settingsOf(ctx)
  return invalidationDeadline(doc.type, localNow(new Date(doc.acceptedAt)).date, {
    months: s.get<number>('dte', 'invalidationMonths'), businessDays: s.get<number>('dte', 'invalidationBusinessDays'),
  })
}

export function responsibleOf(ctx: Ctx): Responsible {
  const r = settingsOf(ctx).get<Responsible | null>('dte', 'responsible')
  if (!r) throw new RuleError('Falta indicar el responsable de los eventos (Factura electrónica › Configuración).', 409, 'responsible_missing')
  return r
}

function replacementOf(ctx: Ctx, doc: DteDoc, req: DteInvalidationRequest): DteDoc | null {
  // A credit note has no replacement (Normativa 2.0): it is just issued again.
  if (req.kind === '2' || (doc.type === '05' && !req.replacement)) return null
  const other = req.replacement && findDoc(ctx, req.replacement)
  if (!other || other.state !== 'aceptado' || other.type !== doc.type) {
    throw new RuleError('Para este motivo, emita antes el documento que lo reemplaza y espere a que Hacienda lo acepte.', 409, 'replacement_required')
  }
  return other
}

// Runs in the transaction that voids the sale; the event is sent afterwards.
export function requestInvalidation(ctx: Ctx, ref: DteRef, req: DteInvalidationRequest): void {
  const doc = requireDoc(ctx, ref)
  if (doc.state === 'invalidacion_pendiente' || doc.state === 'invalidado') return
  if (doc.state !== 'aceptado') throw new RuleError('Hacienda todavía no ha aceptado este documento.', 409, 'dte_in_progress')
  const today = localNow()
  const limit = deadlineOf(ctx, doc)!
  if (today.date > limit) {
    const [y, m, day] = limit.split('-')
    throw new RuleError(`El plazo para invalidar este documento venció el ${day}/${m}/${y}. Corríjalo con una nota de crédito.`, 409, 'invalidation_deadline')
  }
  const replacement = replacementOf(ctx, doc, req)
  const est = establishment(ctx, doc.establishmentId)
  const profile = profileOf(ctx)
  const sent = JSON.parse(doc.json) as { identificacion: { ambiente: string }; receptor: Record<string, string | null> | null }
  const r = sent.receptor
  const responsible = responsibleOf(ctx)
  const requester = req.requester ?? responsible
  const generationCode = randomUUID().toUpperCase()
  const json = {
    identificacion: { version: 3, ambiente: sent.identificacion.ambiente, codigoGeneracion: generationCode, fecEmi: today.date, horEmi: today.time, fusion: null },
    emisor: {
      nit: digits(profile.nit), nombre: profile.legalName, codEstableMH: est.code, codEstable: null, codPuntoVentaMH: est.pos, codPuntoVenta: null,
      telefono: est.phone ?? profile.phone, correo: profile.email,
    },
    documento: {
      tipoDte: doc.type, codigoGeneracion: doc.generationCode, selloRecibido: doc.seal, numeroControl: doc.controlNo, fecEmi: doc.issueDate,
      codigoGeneracionR: replacement?.generationCode ?? null,
      tipoDocumento: r?.tipoDocumento ?? (r?.nit ? '36' : null), numDocumento: r?.numDocumento ?? r?.nit ?? null, nombre: r?.nombre ?? null,
      telefono: r?.telefono ?? null, correo: r?.correo ?? null,
    },
    motivo: {
      tipoAnulacion: Number(req.kind), motivoAnulacion: req.reason,
      nombreResponsable: responsible.name, tipDocResponsable: responsible.docType, numDocResponsable: responsible.docNumber,
      nombreSolicita: requester.name, tipDocSolicita: requester.docType, numDocSolicita: requester.docNumber,
    },
  }
  assertSchema(json, schema)
  const now = nowIso()
  const id = newId()
  ctx.db.insert(v).values({
    id, empresaId: ctx.empresaId, documentId: doc.id, generationCode, kind: req.kind, reason: req.reason, replacementId: replacement?.id ?? null,
    json: JSON.stringify(json), state: 'pendiente', createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  ctx.db.update(d).set({ state: 'invalidacion_pendiente', updatedAt: now }).where(eq(d.id, doc.id)).run()
  auditIn(ctx, 'solicitar-invalidacion', 'dte', doc.id, { kind: req.kind, reason: req.reason })
}

export async function sendInvalidations(ctx: Ctx, documentId?: string): Promise<void> {
  const rows = ctx.db.select().from(v)
    .where(and(eq(v.empresaId, ctx.empresaId), eq(v.state, 'pendiente'), documentId ? eq(v.documentId, documentId) : undefined))
    .orderBy(asc(v.createdAt)).limit(20).all()
  for (const row of rows) {
    const doc = ctx.db.select().from(d).where(eq(d.id, row.documentId)).get()!
    const r = await clientFor(ctx, doc.environment).invalidate({ version: 3, signed: signFor(ctx, doc.environment, row.json) })
    inTx(ctx, (tx) => {
      logAttempt(tx, { documentId: doc.id }, 'invalidacion', r)
      if (r.kind !== 'accepted' && r.kind !== 'rejected') return // tried again on the next round
      const ok = r.kind === 'accepted'
      const now = nowIso()
      tx.db.update(v).set({ state: ok ? 'aceptada' : 'rechazada', seal: ok ? r.seal : null, message: ok ? null : r.message, updatedAt: now }).where(eq(v.id, row.id)).run()
      tx.db.update(d).set({
        state: ok ? 'invalidado' : 'aceptado', updatedAt: now,
        ...(ok ? {} : { rejectCode: r.code, rejectMessage: `Hacienda no aceptó la invalidación: ${r.message}` }),
      }).where(eq(d.id, doc.id)).run()
      auditIn(tx, 'respuesta-invalidacion', 'dte', doc.id, { result: r.kind })
    })
  }
}

// Asks again for a document whose invalidation was rejected.
export function retryInvalidation(ctx: Ctx, documentId: string): void {
  const last = ctx.db.select().from(v).where(and(eq(v.documentId, documentId), eq(v.empresaId, ctx.empresaId))).orderBy(asc(v.createdAt)).all().at(-1)
  if (last?.state !== 'rechazada') throw new RuleError('El documento no tiene una invalidación rechazada.', 409, 'nothing_to_retry')
  const doc = ctx.db.select().from(d).where(eq(d.id, documentId)).get()!
  const replacement = last.replacementId ? ctx.db.select().from(d).where(eq(d.id, last.replacementId)).get()! : null
  inTx(ctx, (tx) => requestInvalidation(tx, doc as DteRef, {
    kind: last.kind as '1', reason: last.reason, replacement: replacement as DteRef | null,
  }))
}
