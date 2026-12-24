import { and, eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { noveltyInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payNovelties as n, payRuns as r } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { notFound } from './common.js'
import { assertTypable } from './concepts.js'
import { employeeRow } from './employees.js'
import { paramsAt } from './params.js'
import { assertEditable, metaOf, runRow, type RunRow } from './run-store.js'

type Input = z.output<typeof noveltyInput>

function validate(ctx: Ctx, run: RunRow, v: Input): void {
  const emp = employeeRow(ctx, v.employeeId)
  const meta = metaOf(run)
  if (meta && meta.employeeId !== v.employeeId) throw new RuleError('La liquidación es de otro empleado.', 409, 'novelty_invalid')
  if (v.kind !== 'concepto' && run.type !== 'planilla') throw new RuleError('Las horas se digitan en la planilla.', 409, 'novelty_invalid')
  if (v.kind === 'concepto') {
    if (!v.conceptId || !v.amount) throw new RuleError('Elija el concepto y escriba el monto.', 400, 'novelty_invalid')
    const concept = assertTypable(ctx, v.conceptId)
    if (run.type === 'aguinaldo' && concept.systemKey !== 'AGUINALDO') {
      throw new RuleError('En el aguinaldo solo se puede digitar el monto del aguinaldo.', 409, 'novelty_invalid')
    }
    return
  }
  if (!v.quantity) throw new RuleError('Escriba la cantidad de horas.', 400, 'novelty_invalid')
  if (v.kind === 'horas' && emp.payType !== 'hora') throw new RuleError('El empleado tiene salario mensual, no por hora.', 409, 'novelty_invalid')
  if (v.kind === 'hora_extra' && !paramsAt(ctx, run.dateTo).values.horas_extras.classes.some((c) => c.code === v.overtimeCode)) {
    throw new RuleError('Elija la clase de hora extra.', 400, 'novelty_invalid')
  }
}

// Changing what was typed sends the payroll back to draft: it must be calculated again.
const backToDraft = (tx: Ctx, runId: string) =>
  tx.db.update(r).set({ status: 'borrador', updatedAt: nowIso() }).where(eq(r.id, runId)).run()

export function addNovelty(ctx: Ctx, runId: string, input: Input): void {
  const run = runRow(ctx, runId)
  assertEditable(run)
  validate(ctx, run, input)
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    tx.db.insert(n).values({ ...input, id, empresaId: tx.empresaId, runId, createdBy: tx.userId, createdAt: now, updatedAt: now }).run()
    backToDraft(tx, runId)
    auditIn(tx, 'novedad', 'planilla', runId, { noveltyId: id, employeeId: input.employeeId, kind: input.kind, conceptId: input.conceptId })
  })
}

export function removeNovelty(ctx: Ctx, runId: string, id: string): void {
  assertEditable(runRow(ctx, runId))
  const row = ctx.db.select().from(n)
    .where(and(eq(n.id, id), eq(n.runId, runId), eq(n.empresaId, ctx.empresaId), eq(n.isActive, true))).get()
  if (!row) throw notFound('La novedad')
  inTx(ctx, (tx) => {
    tx.db.update(n).set({ isActive: false, updatedAt: nowIso() }).where(eq(n.id, id)).run()
    backToDraft(tx, runId)
    auditIn(tx, 'quitar_novedad', 'planilla', runId, { noveltyId: id })
  })
}
