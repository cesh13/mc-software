import { and, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import type { PriorIncome, SalaryRow, priorIncomeInput, salaryInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payPriorIncome as pi, paySalaries as s } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { notFound } from './common.js'
import { employeeRow } from './employees.js'

export function listSalaries(ctx: Ctx, employeeId: string): SalaryRow[] {
  employeeRow(ctx, employeeId)
  return ctx.db.select().from(s)
    .where(and(eq(s.empresaId, ctx.empresaId), eq(s.employeeId, employeeId), eq(s.isActive, true)))
    .orderBy(desc(s.effectiveFrom)).all()
    .map(({ id, effectiveFrom, amount, reason, createdBy, createdAt }) => ({ id, effectiveFrom, amount, reason, createdBy, createdAt }))
}

// A raise is a new row. The audit says that the salary changed, never the amount:
// whoever can read the audit trail may not be allowed to see salaries.
export function addSalary(ctx: Ctx, employeeId: string, input: z.output<typeof salaryInput>): SalaryRow[] {
  if (listSalaries(ctx, employeeId).some((r) => r.effectiveFrom === input.effectiveFrom)) {
    throw new RuleError('Ya hay un sueldo que rige desde esa fecha; anúlelo primero.', 409, 'salary_duplicate')
  }
  const id = newId()
  inTx(ctx, (tx) => {
    tx.db.insert(s).values({ ...input, id, empresaId: tx.empresaId, employeeId, createdBy: tx.userId, createdAt: nowIso() }).run()
    auditIn(tx, 'cambiar_sueldo', 'empleado', employeeId, { effectiveFrom: input.effectiveFrom, reason: input.reason })
  })
  return listSalaries(ctx, employeeId)
}

export function voidSalary(ctx: Ctx, employeeId: string, id: string): SalaryRow[] {
  const row = listSalaries(ctx, employeeId).find((r) => r.id === id)
  if (!row) throw notFound('El sueldo')
  inTx(ctx, (tx) => {
    tx.db.update(s).set({ isActive: false }).where(eq(s.id, id)).run()
    auditIn(tx, 'anular_sueldo', 'empleado', employeeId, { effectiveFrom: row.effectiveFrom })
  })
  return listSalaries(ctx, employeeId)
}

export function listPriorIncome(ctx: Ctx, employeeId: string): PriorIncome[] {
  employeeRow(ctx, employeeId)
  return ctx.db.select().from(pi).where(and(eq(pi.empresaId, ctx.empresaId), eq(pi.employeeId, employeeId)))
    .orderBy(desc(pi.year)).all().map(({ id, year, taxable, withheld, note }) => ({ id, year, taxable, withheld, note }))
}

export function savePriorIncome(ctx: Ctx, employeeId: string, input: z.output<typeof priorIncomeInput>): PriorIncome[] {
  const before = listPriorIncome(ctx, employeeId).find((r) => r.year === input.year)
  const now = nowIso()
  inTx(ctx, (tx) => {
    if (before) tx.db.update(pi).set({ ...input, updatedAt: now }).where(eq(pi.id, before.id)).run()
    else tx.db.insert(pi).values({ ...input, id: newId(), empresaId: tx.empresaId, employeeId, createdAt: now, updatedAt: now }).run()
    auditIn(tx, 'ingresos_previos', 'empleado', employeeId, { year: input.year })
  })
  return listPriorIncome(ctx, employeeId)
}
