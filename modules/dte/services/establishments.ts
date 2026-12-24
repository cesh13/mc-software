import { and, asc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  DTE_TYPES, type DteEnvironment, type DteEstablishment, type dteEstablishmentInput, type DteType,
} from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { dteContingencies as k, dteEstablishments as e } from '../schema.js'
import { auditIn, environmentOf, inTx, sequencesOf, settingsOf, type Ctx } from '../lib/context.js'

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
function keyOf(ctx: Ctx, env: DteEnvironment, est: Row, type: DteType, year: string): string {
  const yearly = settingsOf(ctx).get<boolean>('dte', 'yearlyControlNumber')
  return [env, type, est.code + est.pos, ...(yearly ? [year] : [])].join(':')
}
const numbered = (ctx: Ctx, est: Row) => controlNumbers(ctx, est.id).some((n) => n.last > 0)

export function nextControlNo(ctx: Ctx, env: DteEnvironment, est: Row, type: DteType, date: string): string {
  const seq = sequencesOf(ctx)
  const key = keyOf(ctx, env, est, type, date.slice(0, 4))
  if (!seq.peek(SCOPE, key)) {
    // Starting at 1 could repeat a number already sent from the previous program.
    if (env === 'produccion') {
      throw new RuleError(
        `Falta indicar el último número de control usado para ${est.code}${est.pos} tipo ${type} (Factura electrónica › Configuración).`, 409, 'control_floor_missing',
      )
    }
    seq.define({ scope: SCOPE, key, nextValue: 1, width: 15 })
  }
  return `DTE-${type}-${est.code}${est.pos}-${seq.next(SCOPE, key).formatted}`
}

export function controlNumbers(ctx: Ctx, id: string) {
  const est = establishment(ctx, id)
  const env = environmentOf(ctx)
  const year = nowIso().slice(0, 4)
  return DTE_TYPES.map((type) => {
    const next = sequencesOf(ctx).peek(SCOPE, keyOf(ctx, env, est, type, year))
    return { type, defined: !!next, last: next ? next.value - 1 : 0 }
  })
}

export function setLastControlNumber(ctx: Ctx, id: string, type: DteType, last: number): void {
  const est = establishment(ctx, id)
  const env = environmentOf(ctx)
  inTx(ctx, (tx) => sequencesOf(tx).define({ scope: SCOPE, key: keyOf(tx, env, est, type, nowIso().slice(0, 4)), nextValue: last + 1, width: 15 }))
}
