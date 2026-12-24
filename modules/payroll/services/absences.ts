import { and, desc, eq, gte, lte } from 'drizzle-orm'
import type { z } from 'zod'
import type { Absence, Vacation, absenceInput, vacationInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payAbsences as a, payEmployees as e, payVacations as v } from '../schema.js'
import { addDays } from '../lib/calc/dates.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { notFound } from './common.js'
import { employeeRow, fullName } from './employees.js'

type Range = { employeeId?: string; from?: string; to?: string; inactive?: boolean }

export function listAbsences(ctx: Ctx, q: Range = {}): Absence[] {
  const conds = [eq(a.empresaId, ctx.empresaId)]
  if (q.employeeId) conds.push(eq(a.employeeId, q.employeeId))
  if (q.from) conds.push(gte(a.dateTo, q.from))
  if (q.to) conds.push(lte(a.dateFrom, q.to))
  if (!q.inactive) conds.push(eq(a.isActive, true))
  return ctx.db.select({ a, e }).from(a).innerJoin(e, eq(e.id, a.employeeId)).where(and(...conds))
    .orderBy(desc(a.dateFrom), e.code).all().map((r) => ({
      id: r.a.id, employeeId: r.a.employeeId, employeeCode: r.e.code, employeeName: fullName(r.e), kind: r.a.kind,
      dateFrom: r.a.dateFrom, dateTo: r.a.dateTo, minutes: r.a.minutes, note: r.a.note, isActive: r.a.isActive,
    }))
}

export function createAbsence(ctx: Ctx, input: z.output<typeof absenceInput>): string {
  employeeRow(ctx, input.employeeId)
  if (input.kind !== 'tardanza') {
    const clash = listAbsences(ctx, { employeeId: input.employeeId, from: input.dateFrom, to: input.dateTo }).find((x) => x.kind !== 'tardanza')
    if (clash) throw new RuleError('El empleado ya tiene una ausencia en esas fechas.', 409, 'absence_overlap')
  }
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    tx.db.insert(a).values({ ...input, id, empresaId: tx.empresaId, createdAt: now, updatedAt: now }).run()
    auditIn(tx, 'crear', 'ausencia', id, input)
  })
  return id
}

export function voidAbsence(ctx: Ctx, id: string): void {
  const row = ctx.db.select().from(a).where(and(eq(a.id, id), eq(a.empresaId, ctx.empresaId), eq(a.isActive, true))).get()
  if (!row) throw notFound('La ausencia')
  inTx(ctx, (tx) => {
    tx.db.update(a).set({ isActive: false, updatedAt: nowIso() }).where(eq(a.id, id)).run()
    auditIn(tx, 'anular', 'ausencia', id)
  })
}

export function listVacations(ctx: Ctx, q: { employeeId?: string; inactive?: boolean } = {}): Vacation[] {
  const conds = [eq(v.empresaId, ctx.empresaId)]
  if (q.employeeId) conds.push(eq(v.employeeId, q.employeeId))
  if (!q.inactive) conds.push(eq(v.isActive, true))
  return ctx.db.select({ v, e }).from(v).innerJoin(e, eq(e.id, v.employeeId)).where(and(...conds))
    .orderBy(desc(v.startDate), e.code).all().map((r) => ({
      id: r.v.id, employeeId: r.v.employeeId, employeeCode: r.e.code, employeeName: fullName(r.e), serviceFrom: r.v.serviceFrom,
      serviceTo: r.v.serviceTo, startDate: r.v.startDate, days: r.v.days, isPaid: r.v.runId !== null, isActive: r.v.isActive,
    }))
}

export function createVacation(ctx: Ctx, input: z.output<typeof vacationInput>): string {
  const emp = employeeRow(ctx, input.employeeId)
  if (input.serviceTo <= input.serviceFrom) throw new RuleError('La fecha final no puede ser menor que la inicial.', 400, 'date_invalid')
  if (input.serviceFrom < emp.hireDate) throw new RuleError('El período de servicio empieza antes del ingreso del empleado.', 400, 'date_invalid')
  const mine = listVacations(ctx, { employeeId: input.employeeId })
  if (mine.some((x) => x.serviceFrom <= input.serviceTo && x.serviceTo >= input.serviceFrom)) {
    throw new RuleError('No puede generarle vacación a ese empleado: el período de servicio ya tiene una.', 409, 'vacation_duplicate')
  }
  const end = addDays(input.startDate, input.days - 1)
  if (mine.some((x) => x.startDate <= end && addDays(x.startDate, x.days - 1) >= input.startDate)) {
    throw new RuleError('El empleado ya tiene vacación en esas fechas.', 409, 'vacation_overlap')
  }
  const id = newId()
  const now = nowIso()
  inTx(ctx, (tx) => {
    tx.db.insert(v).values({ ...input, id, empresaId: tx.empresaId, createdAt: now, updatedAt: now }).run()
    auditIn(tx, 'crear', 'vacacion', id, input)
  })
  return id
}

export function voidVacation(ctx: Ctx, id: string): void {
  const row = ctx.db.select().from(v).where(and(eq(v.id, id), eq(v.empresaId, ctx.empresaId), eq(v.isActive, true))).get()
  if (!row) throw notFound('La vacación')
  if (row.runId) throw new RuleError('La vacación ya fue pagada en una planilla cerrada.', 409, 'vacation_paid')
  inTx(ctx, (tx) => {
    tx.db.update(v).set({ isActive: false, updatedAt: nowIso() }).where(eq(v.id, id)).run()
    auditIn(tx, 'anular', 'vacacion', id)
  })
}
