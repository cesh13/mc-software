import { and, asc, eq, inArray, isNotNull, lte } from 'drizzle-orm'
import type { DteRef, DteStatus } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { dteAttempts as a, dteDocuments as d } from '../schema.js'
import { auditIn, inTx, profileOf, taxBooksOf, type Ctx } from '../lib/context.js'
import { digits, VERSIONS } from './build-parts.js'
import { clientFor, type MhAnswer } from './client.js'
import { requireDoc, type DteDoc } from './issue.js'
import { signFor } from './sign.js'
import { statusOf } from './status.js'

// Normativa 2.0 §11: the connection is tried at least every 15 minutes.
const BACKOFF_MIN = [1, 2, 5, 10, 15]
export const nextTry = (attempts: number, now = Date.now()) =>
  new Date(now + BACKOFF_MIN[Math.min(attempts, BACKOFF_MIN.length - 1)]! * 60_000).toISOString()

const byId = (ctx: Ctx, id: string): DteDoc => ctx.db.select().from(d).where(eq(d.id, id)).get()!
const set = (ctx: Ctx, id: string, values: Partial<DteDoc>) =>
  ctx.db.update(d).set({ ...values, updatedAt: nowIso() }).where(eq(d.id, id)).run()

const OUTCOME = { accepted: 'aceptado', rejected: 'rechazado', missing: 'no_existe', unknown: 'sin_respuesta' } as const
export function logAttempt(ctx: Ctx, on: { documentId?: string; contingencyId?: string }, action: 'envio' | 'consulta' | 'invalidacion' | 'contingencia', r: MhAnswer) {
  ctx.db.insert(a).values({
    id: newId(), empresaId: ctx.empresaId, documentId: on.documentId ?? null, contingencyId: on.contingencyId ?? null, action,
    outcome: OUTCOME[r.kind], code: r.kind === 'rejected' ? r.code : null, message: 'message' in r ? r.message : null,
    response: 'raw' in r ? JSON.stringify(r.raw) : null, at: nowIso(),
  }).run()
}

// Stores Hacienda's answer about a document, in one short transaction.
function record(ctx: Ctx, doc: DteDoc, action: 'envio' | 'consulta', r: MhAnswer): void {
  inTx(ctx, (tx) => {
    logAttempt(tx, { documentId: doc.id }, action, r)
    const attempts = doc.attempts + 1
    if (r.kind === 'accepted') {
      set(tx, doc.id, { state: 'aceptado', seal: r.seal, acceptedAt: nowIso(), attempts, nextAttemptAt: null, rejectCode: null, rejectMessage: null })
      taxBooksOf(tx)?.updateDte(
        { sourceModule: 'ventas', sourceRef: doc.sourceRef }, { generationCode: doc.generationCode, controlNo: doc.controlNo, seal: r.seal },
      )
    } else if (r.kind === 'rejected') {
      set(tx, doc.id, { state: 'rechazado', rejectCode: r.code, rejectMessage: r.message, attempts, nextAttemptAt: null })
    } else {
      set(tx, doc.id, { attempts, nextAttemptAt: nextTry(attempts) })
    }
    auditIn(tx, 'respuesta', 'dte', doc.id, { action, result: OUTCOME[r.kind] })
  })
}

// One document at a time per row: a second caller gets the state of the first.
const busy = new Map<string, Promise<void>>()
function once(id: string, work: () => Promise<void>): Promise<void> {
  const running = busy.get(id)
  if (running) return running
  const p = work().finally(() => busy.delete(id))
  busy.set(id, p)
  return p
}

async function query(ctx: Ctx, doc: DteDoc): Promise<MhAnswer> {
  const r = await clientFor(ctx, doc.environment)
    .query({ nit: digits(profileOf(ctx).nit), type: doc.type, generationCode: doc.generationCode })
  record(ctx, doc, 'consulta', r)
  return r
}

async function send(ctx: Ctx, doc: DteDoc): Promise<void> {
  const signed = doc.signed ?? signFor(ctx, doc.environment, doc.json)
  // Marked before using the network: after a crash the document is asked for, not sent blindly.
  set(ctx, doc.id, { signed, state: 'enviado', nextAttemptAt: nextTry(doc.attempts) })
  let r: MhAnswer
  try {
    r = await clientFor(ctx, doc.environment)
      .send({ type: doc.type, version: VERSIONS[doc.type], generationCode: doc.generationCode, signed })
  } catch (e) {
    // Wrong or missing credentials: nothing was sent.
    set(ctx, doc.id, { state: doc.state === 'enviado' ? 'enviado' : 'firmado' })
    throw e
  }
  record(ctx, byId(ctx, doc.id), 'envio', r)
}

// Sends a document, asking Hacienda first when an earlier answer never arrived
// (contratos §6.3): the same signed document goes again only if it is not there.
export async function deliver(ctx: Ctx, id: string): Promise<void> {
  await once(id, async () => {
    const doc = byId(ctx, id)
    if (!['pendiente', 'firmado', 'enviado', 'contingencia'].includes(doc.state)) return
    if (doc.state === 'enviado') {
      const r = await query(ctx, doc)
      if (r.kind !== 'missing') return
    }
    await send(ctx, byId(ctx, id))
  })
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms).unref())

export async function transmit(ctx: Ctx, ref: DteRef, waitMs?: number): Promise<DteStatus> {
  const doc = requireDoc(ctx, ref)
  // In contingency the document waits for the event (contingency.ts).
  if (doc.state !== 'contingencia') {
    const work = deliver(ctx, doc.id)
    if (waitMs === undefined) await work
    else {
      work.catch(() => undefined)
      await Promise.race([work, wait(waitMs)])
    }
  }
  return statusOf(ctx, requireDoc(ctx, ref))
}

export async function reconcile(ctx: Ctx, ref: DteRef): Promise<DteStatus> {
  const doc = requireDoc(ctx, ref)
  if (!['enviado', 'aceptado', 'rechazado'].includes(doc.state)) {
    throw new RuleError('El documento todavía no se ha enviado a Hacienda.', 409, 'dte_not_sent')
  }
  if (doc.state === 'enviado') await once(doc.id, async () => void (await query(ctx, doc)))
  return statusOf(ctx, requireDoc(ctx, ref))
}

// Documents whose turn has come, oldest first.
export function dueDocuments(ctx: Ctx, limit = 20): string[] {
  return ctx.db.select({ id: d.id }).from(d)
    .where(and(eq(d.empresaId, ctx.empresaId), inArray(d.state, ['pendiente', 'firmado', 'enviado']), isNotNull(d.nextAttemptAt), lte(d.nextAttemptAt, nowIso())))
    .orderBy(asc(d.nextAttemptAt)).limit(limit).all().map((r) => r.id)
}
