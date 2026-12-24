import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { dteContingencies as k, dteDocuments as d } from '../schema.js'
import { auditIn, inTx, localNow, profileOf, type Ctx } from '../lib/context.js'
import schema from '../schemas/contingencia-schema-v4.json' with { type: 'json' }
import { assertSchema } from './build.js'
import { digits } from './build-parts.js'
import { clientFor } from './client.js'
import { deliver, logAttempt } from './delivery.js'
import { establishment, openContingency } from './establishments.js'
import { responsibleOf } from './invalidation.js'
import { signFor } from './sign.js'

export function enterContingency(ctx: Ctx, establishmentId: string, input: { type: string; reason: string }): string {
  establishment(ctx, establishmentId)
  if (openContingency(ctx, establishmentId)) throw new RuleError('El establecimiento ya está en contingencia.', 409, 'contingency_open')
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    tx.db.insert(k).values({ id, empresaId: tx.empresaId, establishmentId, ...input, startedAt: now, state: 'abierta', createdBy: tx.userId, updatedAt: now }).run()
    auditIn(tx, 'entrar-contingencia', 'establecimiento', establishmentId, input)
  })
  return id
}

const documentsOf = (ctx: Ctx, id: string) =>
  ctx.db.select().from(d).where(and(eq(d.contingencyId, id), eq(d.state, 'contingencia'))).orderBy(asc(d.createdAt)).all()

export function leaveContingency(ctx: Ctx, establishmentId: string): string {
  const open = openContingency(ctx, establishmentId)
  if (!open) throw new RuleError('El establecimiento no está en contingencia.', 409, 'contingency_closed')
  const pending = documentsOf(ctx, open.id).length
  inTx(ctx, (tx) => {
    const now = nowIso()
    tx.db.update(k).set({ state: pending ? 'por_reportar' : 'sin_documentos', endedAt: now, updatedAt: now }).where(eq(k.id, open.id)).run()
    auditIn(tx, 'salir-contingencia', 'establecimiento', establishmentId, { documents: pending })
  })
  return open.id
}

type Row = typeof k.$inferSelect
const EVENT_MAX = 1000

function eventJson(ctx: Ctx, row: Row, docs: ReturnType<typeof documentsOf>) {
  const profile = profileOf(ctx)
  const est = establishment(ctx, row.establishmentId)
  const responsible = responsibleOf(ctx)
  const [now, from, to] = [localNow(), localNow(new Date(row.startedAt)), localNow(new Date(row.endedAt!))]
  return {
    identificacion: {
      version: 4, ambiente: docs[0]!.environment === 'produccion' ? '01' : '00', codigoGeneracion: randomUUID().toUpperCase(), fTransmision: now.date, hTransmision: now.time,
    },
    emisor: {
      nit: digits(profile.nit), nombre: profile.legalName, nombreResponsable: responsible.name, tipoDocResponsable: responsible.docType,
      numeroDocResponsable: responsible.docNumber,
      // CAT-009 by the first letter of the code: M main house, B warehouse, P yard, S branch.
      tipoEstablecimiento: ({ M: '02', B: '04', P: '07' } as Record<string, string>)[est.code[0]!] ?? '01',
      codEstableMH: est.code, codPuntoVentaMH: est.pos, telefono: est.phone ?? profile.phone, correo: profile.email,
    },
    detalleDTE: docs.map((x, n) => ({ noItem: n + 1, tipoDoc: x.type, codigoGeneracion: x.generationCode })),
    motivo: {
      fInicio: from.date, fFin: to.date, hInicio: from.time, hFin: to.time, tipoContingencia: Number(row.type), motivoContingencia: row.reason || null,
    },
  }
}

// Reports closed contingencies and then sends their documents. Hacienda gives 24
// hours for the event and 72 for the documents, so it runs on every round.
export async function reportContingencies(ctx: Ctx, only?: string): Promise<void> {
  const rows = ctx.db.select().from(k)
    .where(and(eq(k.empresaId, ctx.empresaId), inArray(k.state, ['por_reportar', 'reportada']), only ? eq(k.id, only) : undefined)).all()
  for (const row of rows) {
    const docs = documentsOf(ctx, row.id)
    if (!docs.length) continue
    if (row.state === 'por_reportar') {
      const batch = docs.slice(0, EVENT_MAX)
      const json = eventJson(ctx, row, batch)
      assertSchema(json, schema)
      const env = docs[0]!.environment
      const r = await clientFor(ctx, env).contingency({ nit: digits(profileOf(ctx).nit), signed: signFor(ctx, env, JSON.stringify(json)) })
      inTx(ctx, (tx) => {
        logAttempt(tx, { contingencyId: row.id }, 'contingencia', r)
        if (r.kind !== 'accepted' && r.kind !== 'rejected') return
        tx.db.update(k).set({
          state: r.kind === 'accepted' ? 'reportada' : 'rechazada', seal: r.kind === 'accepted' ? r.seal : null,
          message: r.kind === 'rejected' ? r.message : null, updatedAt: nowIso(),
        }).where(eq(k.id, row.id)).run()
        auditIn(tx, 'reportar-contingencia', 'contingencia', row.id, { result: r.kind, documents: batch.length })
      })
      if (r.kind !== 'accepted') continue
    }
    for (const x of docs) await deliver(ctx, x.id)
  }
}

// A rejected event is corrected (type or reason) and reported again.
export function retryContingency(ctx: Ctx, id: string, input: { type: string; reason: string }): void {
  const row = ctx.db.select().from(k).where(and(eq(k.id, id), eq(k.empresaId, ctx.empresaId))).get()
  if (row?.state !== 'rechazada') throw new RuleError('La contingencia no está rechazada.', 409, 'nothing_to_retry')
  inTx(ctx, (tx) => {
    tx.db.update(k).set({ ...input, state: 'por_reportar', message: null, updatedAt: nowIso() }).where(eq(k.id, id)).run()
    auditIn(tx, 'corregir-contingencia', 'contingencia', id, input)
  })
}

export const listContingencies = (ctx: Ctx) =>
  ctx.db.select().from(k).where(eq(k.empresaId, ctx.empresaId)).orderBy(desc(k.startedAt)).limit(100).all()
    .map((r) => ({ ...r, documents: documentsOf(ctx, r.id).length }))
