import { and, asc, desc, eq, lte } from 'drizzle-orm'
import type { z } from 'zod'
import type { Employee, employeeInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payDepartments as d, payEmployees as e, payPositions as pos, paySalaries as s } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { departments, positions } from './catalogs.js'
import { canSeeSalaries, notFound, uniqueOr } from './common.js'

export type EmployeeRow = typeof e.$inferSelect
type Input = z.output<typeof employeeInput>

export const fullName = (r: Pick<EmployeeRow, 'firstName' | 'secondName' | 'firstSurname' | 'secondSurname' | 'marriedSurname'>) =>
  [r.firstName, r.secondName, r.firstSurname, r.secondSurname, r.marriedSurname && `de ${r.marriedSurname}`].filter(Boolean).join(' ')

// Salary in force on a date (per month, or per hour for employees paid by the hour).
export function salaryAt(ctx: Ctx, employeeId: string, date: string): string | null {
  return ctx.db.select({ amount: s.amount }).from(s)
    .where(and(eq(s.empresaId, ctx.empresaId), eq(s.employeeId, employeeId), eq(s.isActive, true), lte(s.effectiveFrom, date)))
    .orderBy(desc(s.effectiveFrom), desc(s.createdAt)).limit(1).get()?.amount ?? null
}

export function employeeRow(ctx: Ctx, id: string): EmployeeRow {
  const row = ctx.db.select().from(e).where(and(eq(e.id, id), eq(e.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El empleado')
  return row
}

function toEmployee(ctx: Ctx, r: { e: EmployeeRow; d: { name: string } | null; p: { name: string } | null }): Employee {
  const { empresaId: _e, createdAt: _c, updatedAt: _u, ...rest } = r.e
  const visible = canSeeSalaries(ctx)
  return {
    ...rest, name: fullName(r.e), departmentName: r.d?.name ?? null, positionName: r.p?.name ?? null,
    bankAccount: visible ? rest.bankAccount : null,
    salary: visible ? salaryAt(ctx, r.e.id, nowIso().slice(0, 10)) : null,
  }
}

const query = (ctx: Ctx) => ctx.db.select({ e, d, p: pos }).from(e)
  .leftJoin(d, eq(d.id, e.departmentId)).leftJoin(pos, eq(pos.id, e.positionId))

export function listEmployees(ctx: Ctx, inactive = false): Employee[] {
  const conds = [eq(e.empresaId, ctx.empresaId)]
  if (!inactive) conds.push(eq(e.isActive, true))
  return query(ctx).where(and(...conds)).orderBy(asc(e.code)).all().map((r) => toEmployee(ctx, r))
}

export function getEmployee(ctx: Ctx, id: string): Employee {
  const row = query(ctx).where(and(eq(e.id, id), eq(e.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El empleado')
  return toEmployee(ctx, row)
}

function validate(ctx: Ctx, v: Partial<Input>, before?: EmployeeRow): void {
  if (v.departmentId) departments.get(ctx, v.departmentId)
  if (v.positionId) positions.get(ctx, v.positionId)
  if (v.payType && before && v.payType !== before.payType && salaryAt(ctx, before.id, '9999-12-31')) {
    throw new RuleError('El empleado ya tiene sueldo registrado: no se puede cambiar entre salario mensual y por hora.', 409, 'pay_type_locked')
  }
}

const dup = (code: string) => `Código ya existe: ${code}.`

export function createEmployee(ctx: Ctx, input: Input): Employee {
  validate(ctx, input)
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    uniqueOr(dup(input.code), () => tx.db.insert(e).values({ ...input, id, empresaId: tx.empresaId, createdAt: now, updatedAt: now }).run())
    auditIn(tx, 'crear', 'empleado', id, { code: input.code })
  })
  return getEmployee(ctx, id)
}

// The audit keeps which fields changed, not personal data.
export function updateEmployee(ctx: Ctx, id: string, input: Partial<Input>): Employee {
  const before = employeeRow(ctx, id)
  // Whoever cannot see the bank account receives it blank and must not erase it.
  const patch = { ...input }
  if (!canSeeSalaries(ctx)) delete patch.bankAccount
  validate(ctx, patch, before)
  const fields = (Object.keys(patch) as (keyof Input)[]).filter((k) => patch[k] !== undefined && patch[k] !== before[k])
  if (!fields.length) return getEmployee(ctx, id)
  inTx(ctx, (tx) => {
    uniqueOr(dup(patch.code ?? before.code), () => tx.db.update(e).set({ ...patch, updatedAt: nowIso() }).where(eq(e.id, id)).run())
    auditIn(tx, 'modificar', 'empleado', id, { code: before.code, fields })
  })
  return getEmployee(ctx, id)
}

export function setEmployeeActive(ctx: Ctx, id: string, active: boolean): Employee {
  const row = employeeRow(ctx, id)
  if (row.isActive === active) throw new RuleError(`El empleado ya está ${active ? 'activo' : 'inactivo'}.`, 409, 'same_state')
  if (active && row.terminationDate) {
    throw new RuleError('El empleado está liquidado. Reabra la liquidación o cree un código nuevo si fue recontratado.', 409, 'employee_terminated')
  }
  inTx(ctx, (tx) => {
    tx.db.update(e).set({ isActive: active, updatedAt: nowIso() }).where(eq(e.id, id)).run()
    auditIn(tx, active ? 'reactivar' : 'desactivar', 'empleado', id, { code: row.code })
  })
  return getEmployee(ctx, id)
}

