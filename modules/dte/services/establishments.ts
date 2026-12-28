import { and, asc, eq, lt } from 'drizzle-orm'
import type { z } from 'zod'
import {
  DTE_TYPES, type DteEnvironment, type DteEstablishment, type dteEstablishmentInput, type DteNumberingScope, type DteType,
} from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { dteContingencies as k, dteDocuments as d, dteEstablishments as e } from '../schema.js'
import { auditIn, environmentOf, inTx, localNow, sequencesOf, settingsOf, type Ctx } from '../lib/context.js'

type Row = typeof e.$inferSelect
type Values = z.output<typeof dteEstablishmentInput>

export function establishment(ctx: Ctx, id: string): Row {
  const row = ctx.db.select().from(e).where(and(eq(e.id, id), eq(e.empresaId, ctx.empresaId))).get()
  if (!row) throw new RuleError('El establecimiento no existe.', 404, 'not_found')
  return row
}

export const openContingency = (ctx: Ctx, establishmentId: string) =>
  ctx.db.select().from(k).where(and(eq(k.empresaId, ctx.empresaId), eq(k.establishmentId, establishmentId), eq(k.state, 'abierta'))).get() ?? null

export function listEstablishments(ctx: Ctx, inactive: boolean): DteEstablishment[] {
  const rows = ctx.db.select().from(e)
    .where(and(eq(e.empresaId, ctx.empresaId), inactive ? undefined : eq(e.isActive, true))).orderBy(asc(e.code), asc(e.pos)).all()
  return rows.map((r) => ({
    id: r.id, name: r.name, code: r.code, pos: r.pos, phone: r.phone, address: r.address, isActive: r.isActive,
    contingencyId: openContingency(ctx, r.id)?.id ?? null,
  }))
}

export function saveEstablishment(ctx: Ctx, input: Values, id?: string): string {
  const before = id ? establishment(ctx, id) : null
  // The codes are part of numbers already issued.
  if (before && (before.code !== input.code || before.pos !== input.pos) && numbered(ctx, before)) {
    throw new RuleError('Ya hay documentos con estos códigos; cree otro establecimiento.', 409, 'establishment_locked')
  }
  const rowId = id ?? newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    const dup = tx.db.select({ id: e.id }).from(e)
      .where(and(eq(e.empresaId, tx.empresaId), eq(e.code, input.code), eq(e.pos, input.pos))).get()
    if (dup && dup.id !== id) throw new RuleError('Ya existe ese establecimiento y punto de venta.', 409, 'code_duplicate')
    if (before) tx.db.update(e).set({ ...input, updatedAt: now }).where(eq(e.id, rowId)).run()
    else tx.db.insert(e).values({ ...input, id: rowId, empresaId: tx.empresaId, createdAt: now, updatedAt: now }).run()
    auditIn(tx, before ? 'modificar' : 'crear', 'establecimiento', rowId, { before, after: input })
  })
  return rowId
}

export function setEstablishmentActive(ctx: Ctx, id: string, isActive: boolean): void {
  establishment(ctx, id)
  if (!isActive && openContingency(ctx, id)) throw new RuleError('Salga primero de la contingencia.', 409, 'contingency_open')
  inTx(ctx, (tx) => {
    tx.db.update(e).set({ isActive, updatedAt: nowIso() }).where(eq(e.id, id)).run()
    auditIn(tx, isActive ? 'reactivar' : 'desactivar', 'establecimiento', id)
  })
}

// ── Control numbers ─────────────────────────────────────────────────────
const SCOPE = 'dte'
// Normativa 2.0 §7.1.2: the correlative starts again at 1 every year.
function keyOf(ctx: Ctx, env: DteEnvironment, est: Row, type: DteType, year: string): string {
  const scope = settingsOf(ctx).get<DteNumberingScope>('dte', 'numberingScope')
  const part = { empresa: 'todos', establecimiento: est.code, autorizado: `${est.code}${est.pos}:${type}` }[scope]
  return [env, year, part].join(':')
}
const currentYear = () => localNow().date.slice(0, 4)
const numbered = (ctx: Ctx, est: Row) =>
  !!ctx.db.select({ id: d.id }).from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.establishmentId, est.id))).limit(1).get()

// The previous program may have issued this year. Once this one has issued in an
// earlier year, a new year needs no floor.
function needsFloor(ctx: Ctx, env: DteEnvironment, year: string): boolean {
  return env === 'produccion' && !ctx.db.select({ id: d.id }).from(d)
    .where(and(eq(d.empresaId, ctx.empresaId), eq(d.environment, env), lt(d.issueDate, `${year}-01-01`))).limit(1).get()
}

export function nextControlNo(ctx: Ctx, env: DteEnvironment, est: Row, type: DteType, date: string): string {
  const seq = sequencesOf(ctx)
  const year = date.slice(0, 4)
  const key = keyOf(ctx, env, est, type, year)
  if (!seq.peek(SCOPE, key)) {
    if (needsFloor(ctx, env, year)) {
      throw new RuleError(
        `Falta indicar el último número de control usado en ${year} por ${est.code}${est.pos} (Factura electrónica › Configuración).`, 409, 'control_floor_missing',
      )
    }
    seq.define({ scope: SCOPE, key, nextValue: 1, width: 15 })
  }
  // After changing the scope within a year, some numbers of the new series are taken.
  for (;;) {
    const controlNo = `DTE-${type}-${est.code}${est.pos}-${seq.next(SCOPE, key).formatted}`
    const used = ctx.db.select({ id: d.id }).from(d)
      .where(and(eq(d.empresaId, ctx.empresaId), eq(d.environment, env), eq(d.issueYear, year), eq(d.controlNo, controlNo))).get()
    if (!used) return controlNo
  }
}

// One row per correlative that this establishment uses this year.
export function controlNumbers(ctx: Ctx, id: string) {
  const est = establishment(ctx, id)
  const env = environmentOf(ctx)
  const byType = settingsOf(ctx).get<DteNumberingScope>('dte', 'numberingScope') === 'autorizado'
  return (byType ? DTE_TYPES : [DTE_TYPES[0]]).map((type) => {
    const next = sequencesOf(ctx).peek(SCOPE, keyOf(ctx, env, est, type, currentYear()))
    return { type: byType ? type : null, defined: !!next, last: next ? next.value - 1 : 0 }
  })
}

export function setLastControlNumber(ctx: Ctx, id: string, type: DteType | null, last: number): void {
  const est = establishment(ctx, id)
  const env = environmentOf(ctx)
  inTx(ctx, (tx) => {
    const key = keyOf(tx, env, est, type ?? DTE_TYPES[0], currentYear())
    sequencesOf(tx).define({ scope: SCOPE, key, nextValue: last + 1, width: 15 })
    auditIn(tx, 'numeracion', 'establecimiento', id, { key, last })
  })
}
