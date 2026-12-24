import { and, asc, eq, isNull } from 'drizzle-orm'
import type { z } from 'zod'
import { conceptInput, type ConceptAccount, type PayConcept, type conceptAccountInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { coaAccountsRef as acc } from '../refs.js'
import { payConceptAccounts as ca, payConcepts as c } from '../schema.js'
import type { ConceptMap, SystemKey } from '../lib/calc/types.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { STARTING_CONCEPTS } from '../lib/system-concepts.js'
import { assertCostCenter, notFound, uniqueOr } from './common.js'

const view = (r: typeof c.$inferSelect): PayConcept => ({
  id: r.id, code: r.code, name: r.name, kind: r.kind, systemKey: r.systemKey, affectsIsss: r.affectsIsss,
  affectsPension: r.affectsPension, affectsTax: r.affectsTax, isActive: r.isActive,
})

export function loadStartingConcepts(tx: Ctx): number {
  const now = nowIso()
  let added = 0
  STARTING_CONCEPTS.forEach((d, i) => {
    added += tx.db.insert(c).values({
      id: newId(), empresaId: tx.empresaId, code: d.code, name: d.name, kind: d.kind, systemKey: d.key ?? null,
      affectsIsss: !!d.isss, affectsPension: !!d.pension, affectsTax: !!d.tax, sort: (i + 1) * 10, createdAt: now, updatedAt: now,
    }).onConflictDoNothing().run().changes
  })
  return added
}

export function listConcepts(ctx: Ctx, inactive = false): PayConcept[] {
  const conds = [eq(c.empresaId, ctx.empresaId)]
  if (!inactive) conds.push(eq(c.isActive, true))
  return ctx.db.select().from(c).where(and(...conds)).orderBy(asc(c.sort), asc(c.code)).all().map(view)
}

export function getConcept(ctx: Ctx, id: string): PayConcept {
  const row = ctx.db.select().from(c).where(and(eq(c.id, id), eq(c.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El concepto')
  return view(row)
}

// A concept people may type or schedule: active, and not a legal deduction or an employer cost.
export function assertTypable(ctx: Ctx, id: string): PayConcept {
  const row = getConcept(ctx, id)
  if (!row.isActive) throw new RuleError(`El concepto ${row.code} está inactivo.`, 409, 'concept_inactive')
  const byHand = row.systemKey === null || (row.kind === 'ingreso' && row.systemKey !== 'SUELDO')
  if (!byHand) throw new RuleError(`${row.name} lo calcula el sistema; no se digita.`, 409, 'concept_system')
  return row
}

export function createConcept(ctx: Ctx, input: z.output<typeof conceptInput>): PayConcept {
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    uniqueOr(`Ya existe un concepto con el código ${input.code}.`, () =>
      tx.db.insert(c).values({ ...input, id, empresaId: tx.empresaId, sort: input.kind === 'ingreso' ? 115 : 205, createdAt: now, updatedAt: now }).run())
    auditIn(tx, 'crear', 'concepto', id, input)
  })
  return getConcept(ctx, id)
}

export function updateConcept(ctx: Ctx, id: string, input: Partial<z.output<typeof conceptInput>>): PayConcept {
  const before = getConcept(ctx, id)
  if ((input.kind && input.kind !== before.kind) || (before.systemKey && input.code && input.code !== before.code)) {
    throw new RuleError('No se puede cambiar el tipo de un concepto ni el código de uno del sistema.', 409, 'concept_locked')
  }
  inTx(ctx, (tx) => {
    uniqueOr(`Ya existe un concepto con el código ${input.code}.`, () =>
      tx.db.update(c).set({ ...input, updatedAt: nowIso() }).where(eq(c.id, id)).run())
    auditIn(tx, 'modificar', 'concepto', id, { before, after: input })
  })
  return getConcept(ctx, id)
}

export function setConceptActive(ctx: Ctx, id: string, active: boolean): PayConcept {
  const row = getConcept(ctx, id)
  if (row.systemKey && !active) throw new RuleError('Los conceptos del sistema no se desactivan.', 409, 'concept_locked')
  inTx(ctx, (tx) => {
    tx.db.update(c).set({ isActive: active, updatedAt: nowIso() }).where(eq(c.id, id)).run()
    auditIn(tx, active ? 'reactivar' : 'desactivar', 'concepto', id)
  })
  return getConcept(ctx, id)
}

export function conceptMap(ctx: Ctx): ConceptMap {
  const rows = ctx.db.select().from(c).where(eq(c.empresaId, ctx.empresaId)).all()
  const ids = new Map(rows.map((r) => [r.id, r]))
  const keys = new Map(rows.filter((r) => r.systemKey).map((r) => [r.systemKey as SystemKey, r]))
  return {
    byId: (id) => ids.get(id)!,
    byKey: (key) => {
      const row = keys.get(key)
      if (!row) throw new RuleError('Faltan los conceptos del sistema: cárguelos en Planilla › Parámetros de ley.', 409, 'concepts_missing')
      return row
    },
  }
}

export function listConceptAccounts(ctx: Ctx): ConceptAccount[] {
  return ctx.db.select().from(ca).where(eq(ca.empresaId, ctx.empresaId)).all()
    .map(({ conceptId, costCenterId, debitAccountId, creditAccountId }) => ({ conceptId, costCenterId, debitAccountId, creditAccountId }))
}

function assertAccount(ctx: Ctx, id: string | null): void {
  if (!id) return
  const row = ctx.db.select().from(acc).where(and(eq(acc.id, id), eq(acc.empresaId, ctx.empresaId))).get()
  if (!row?.isDetail || !row.isActive) throw new RuleError('La cuenta no existe, está inactiva o no es de detalle.', 400, 'account_invalid')
}

export function saveConceptAccount(ctx: Ctx, input: z.output<typeof conceptAccountInput>): ConceptAccount[] {
  const concept = getConcept(ctx, input.conceptId)
  assertCostCenter(ctx, input.costCenterId)
  assertAccount(ctx, input.debitAccountId)
  assertAccount(ctx, input.creditAccountId)
  const values = {
    debitAccountId: concept.kind === 'descuento' ? null : input.debitAccountId,
    creditAccountId: concept.kind === 'ingreso' ? null : input.creditAccountId, updatedAt: nowIso(),
  }
  const same = and(
    eq(ca.empresaId, ctx.empresaId), eq(ca.conceptId, input.conceptId),
    input.costCenterId ? eq(ca.costCenterId, input.costCenterId) : isNull(ca.costCenterId),
  )
  inTx(ctx, (tx) => {
    const before = tx.db.select().from(ca).where(same).get()
    if (before) tx.db.update(ca).set(values).where(eq(ca.id, before.id)).run()
    else tx.db.insert(ca).values({ id: newId(), empresaId: tx.empresaId, conceptId: input.conceptId, costCenterId: input.costCenterId, ...values }).run()
    auditIn(tx, 'cuentas', 'concepto', input.conceptId, { before: before ?? null, after: input })
  })
  return listConceptAccounts(ctx)
}
