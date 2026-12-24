import { and, asc, desc, eq, lte } from 'drizzle-orm'
import {
  DEFAULT_PARAMS, PARAM_KINDS, PARAM_LABELS, PARAM_SCHEMAS, isIsoDate, type ParamKind, type ParamSet, type ParamValues,
} from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payParamSets as p } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { notFound } from './common.js'

const view = (r: typeof p.$inferSelect): ParamSet => ({
  id: r.id, kind: r.kind as ParamKind, effectiveFrom: r.effectiveFrom, value: JSON.parse(r.value), source: r.source,
  isConfirmed: r.isConfirmed, confirmedBy: r.confirmedBy, confirmedAt: r.confirmedAt,
})

export function listParams(ctx: Ctx): ParamSet[] {
  return ctx.db.select().from(p).where(eq(p.empresaId, ctx.empresaId))
    .orderBy(asc(p.kind), desc(p.effectiveFrom)).all().map(view)
}

function getParam(ctx: Ctx, id: string): ParamSet {
  const row = ctx.db.select().from(p).where(and(eq(p.id, id), eq(p.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El parámetro')
  return view(row)
}

// Adds the values that ship with the program; never touches one that is already there.
export function loadDefaultParams(tx: Ctx): number {
  const now = nowIso()
  let added = 0
  for (const d of DEFAULT_PARAMS) {
    const r = tx.db.insert(p).values({
      id: newId(), empresaId: tx.empresaId, kind: d.kind, effectiveFrom: d.effectiveFrom, value: JSON.stringify(d.value),
      source: d.source, createdAt: now, updatedAt: now,
    }).onConflictDoNothing().run()
    added += r.changes
  }
  return added
}

// Same kind and date replaces the value and asks for confirmation again.
export function saveParam(ctx: Ctx, input: { kind: ParamKind; effectiveFrom: string; value?: unknown; source: string }): ParamSet {
  if (!isIsoDate(input.effectiveFrom)) throw new RuleError('La fecha desde la que rige no es válida.', 400, 'invalid_date')
  const parsed = PARAM_SCHEMAS[input.kind].safeParse(input.value)
  if (!parsed.success) {
    const why = parsed.error.issues.map((i) => i.message).join(' ')
    throw new RuleError(`${PARAM_LABELS[input.kind]}: ${why}`, 400, 'param_invalid')
  }
  const now = nowIso()
  const same = and(eq(p.empresaId, ctx.empresaId), eq(p.kind, input.kind), eq(p.effectiveFrom, input.effectiveFrom))
  const before = ctx.db.select().from(p).where(same).get()
  const id = before?.id ?? newId()
  const values = {
    value: JSON.stringify(parsed.data), source: input.source, isConfirmed: false, confirmedBy: null, confirmedAt: null, updatedAt: now,
  }
  inTx(ctx, (tx) => {
    if (before) tx.db.update(p).set(values).where(eq(p.id, id)).run()
    else tx.db.insert(p).values({ id, empresaId: tx.empresaId, kind: input.kind, effectiveFrom: input.effectiveFrom, createdAt: now, ...values }).run()
    auditIn(tx, before ? 'modificar' : 'crear', 'parametro', id, {
      kind: input.kind, effectiveFrom: input.effectiveFrom, before: before ? JSON.parse(before.value) : null, after: parsed.data,
    })
  })
  return getParam(ctx, id)
}

export function confirmParam(ctx: Ctx, id: string, confirmed: boolean): ParamSet {
  const row = getParam(ctx, id)
  inTx(ctx, (tx) => {
    tx.db.update(p).set({
      isConfirmed: confirmed, confirmedBy: confirmed ? tx.userId : null, confirmedAt: confirmed ? nowIso() : null, updatedAt: nowIso(),
    }).where(eq(p.id, id)).run()
    auditIn(tx, confirmed ? 'confirmar' : 'quitar_confirmacion', 'parametro', id, { kind: row.kind, effectiveFrom: row.effectiveFrom })
  })
  return getParam(ctx, id)
}

export type InForce = { values: ParamValues; unconfirmed: ParamKind[] }

// Every parameter in force on a date. Missing ones stop the calculation.
export function paramsAt(ctx: Ctx, date: string): InForce {
  const values: Record<string, unknown> = {}
  const missing: string[] = []
  const unconfirmed: ParamKind[] = []
  for (const kind of PARAM_KINDS) {
    const row = ctx.db.select().from(p)
      .where(and(eq(p.empresaId, ctx.empresaId), eq(p.kind, kind), lte(p.effectiveFrom, date)))
      .orderBy(desc(p.effectiveFrom)).limit(1).get()
    if (!row) missing.push(PARAM_LABELS[kind])
    else {
      values[kind] = JSON.parse(row.value)
      if (!row.isConfirmed) unconfirmed.push(kind)
    }
  }
  if (missing.length) {
    throw new RuleError(
      `Faltan parámetros de ley vigentes a esa fecha: ${missing.join(', ')}. Cárguelos en Planilla › Parámetros de ley.`, 409, 'params_missing',
    )
  }
  return { values: values as ParamValues, unconfirmed }
}
