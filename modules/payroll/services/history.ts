import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import { toMoney, type RunType } from '@accounting/shared'
import { payConcepts as c, payEmployees as e, payRunItems as i, payRunLines as l, payRuns as r } from '../schema.js'
import type { SystemKey } from '../lib/calc/types.js'
import type { Ctx } from '../lib/context.js'
import type { EmployeeRow } from './employees.js'

type Item = { key: string | null; kind: string; amount: string; quantity: string | null; taxOnly: boolean }
export type PaidLine = {
  period: string; type: RunType; employee: EmployeeRow; line: typeof l.$inferSelect; items: Item[]
}

// Every closed line between two months, with its concepts: the only source of
// reports and official files (the legacy kept three separate accumulators).
export function paidLines(ctx: Ctx, from: string, to: string): PaidLine[] {
  const inRange = and(eq(r.empresaId, ctx.empresaId), eq(r.status, 'cerrada'), gte(r.period, from), lte(r.period, to))
  const out = new Map<string, PaidLine>()
  const lines = ctx.db.select({ l, e, period: r.period, type: r.type }).from(l).innerJoin(r, eq(r.id, l.runId))
    .innerJoin(e, eq(e.id, l.employeeId)).where(inRange).orderBy(asc(e.code), asc(r.period)).all()
  for (const x of lines) out.set(x.l.id, { period: x.period, type: x.type, employee: x.e, line: x.l, items: [] })
  const items = ctx.db.select({ i, c }).from(i).innerJoin(c, eq(c.id, i.conceptId))
    .innerJoin(l, eq(l.id, i.lineId)).innerJoin(r, eq(r.id, l.runId)).where(inRange).all()
  for (const x of items) {
    out.get(x.i.lineId)?.items.push({
      key: x.c.systemKey, kind: x.i.kind, amount: x.i.amount, quantity: x.i.quantity,
      taxOnly: x.c.systemKey === null && x.c.kind === 'ingreso' && x.c.affectsTax && !x.c.affectsIsss,
    })
  }
  return [...out.values()]
}

export function byEmployee(rows: PaidLine[]): PaidLine[][] {
  const groups = new Map<string, PaidLine[]>()
  for (const x of rows) groups.set(x.employee.id, [...(groups.get(x.employee.id) ?? []), x])
  return [...groups.values()]
}

export const total = (values: string[]): string => toMoney(values.reduce((a, v) => a.plus(v), new Decimal(0)))

export const ofKeys = (rows: PaidLine[], ...keys: SystemKey[]): string =>
  total(rows.flatMap((x) => x.items.filter((y) => keys.includes(y.key as SystemKey)).map((y) => y.amount)))

export const ofLine = (rows: PaidLine[], key: 'gross' | 'net' | 'taxBase' | 'isssBase' | 'pensionBase' | 'exemptAguinaldo'): string =>
  total(rows.map((x) => x.line[key]))
