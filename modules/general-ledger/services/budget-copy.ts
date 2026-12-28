import { and, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm'
import { RuleError } from '@accounting/shared/server'
import type { Budget, FiscalYear, budgetCopyInput } from '@accounting/shared'
import type { z } from 'zod'
import { glJournalEntries as e, glJournalLines as l } from '../schema.js'
import { coaAccountsRef as acc } from '../refs.js'
import { centsToMoney, fromSqlCents, sqlCents, toCents } from '../lib/cents.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { natured } from './accounts.js'
import { countedEntries } from './balances.js'
import { budgetRows, ensureFiscalYear, getBudget, writeRow, type RowKey } from './budgets.js'
import { fiscalYearOf, periodsOfYear } from './fiscal-years.js'

type Row = RowKey & { months: string[] }

// What gastos and ingresos detail accounts really moved each month, without
// the annual closing entry. Only accounts still active.
function actualRows(ctx: Ctx, fy: FiscalYear): Row[] {
  const periods = periodsOfYear(fy)
  const found = ctx.db
    .select({
      accountId: l.accountId, costCenterId: l.costCenterId, type: acc.type, requires: acc.requiresCostCenter, period: e.period,
      debit: sql<number>`sum(${sqlCents(l.debit)})`, credit: sql<number>`sum(${sqlCents(l.credit)})`,
    })
    .from(l)
    .innerJoin(e, eq(e.id, l.entryId))
    .innerJoin(acc, eq(acc.id, l.accountId))
    .where(and(
      ...countedEntries(ctx), ne(e.source, 'cierre'), gte(e.period, fy.startPeriod), lte(e.period, fy.endPeriod),
      inArray(acc.type, ['gastos', 'ingresos']), eq(acc.isDetail, true), eq(acc.isActive, true),
    ))
    .groupBy(l.accountId, l.costCenterId, e.period)
    .all()
  const rows = new Map<string, RowKey & { cents: bigint[] }>()
  for (const r of found) {
    const costCenterId = r.requires ? r.costCenterId : null
    const key = `${r.accountId}|${costCenterId ?? ''}`
    const row = rows.get(key) ?? { accountId: r.accountId, costCenterId, cents: Array<bigint>(periods.length).fill(0n) }
    const i = periods.indexOf(r.period)
    row.cents[i] = row.cents[i]! + natured(r.type, fromSqlCents(r.debit), fromSqlCents(r.credit))
    rows.set(key, row)
  }
  return [...rows.values()].map(({ cents, ...r }) => ({ ...r, months: cents.map(centsToMoney) }))
}

// amount × (100 + percent) / 100, half away from zero.
export function raise(amount: string, percent: string): string {
  const factor = 10000n + toCents(percent)
  const raw = toCents(amount) * factor
  const abs = raw < 0n ? -raw : raw
  const cents = (abs * 2n + 10000n) / 20000n
  return centsToMoney(raw < 0n ? -cents : cents)
}

// Fills a year from another year's budget or real movement, month by month.
export function copyBudget(ctx: Ctx, input: z.output<typeof budgetCopyInput>): Budget {
  inTx(ctx, (tx) => {
    const from = fiscalYearOf(tx, input.fromPeriod)
    const to = ensureFiscalYear(tx, input.period)
    if (input.source === 'presupuesto' && from.startPeriod === to.startPeriod) {
      throw new RuleError('Elija un ejercicio distinto para copiar su presupuesto.', 400, 'same_fiscal_year')
    }
    const rows: Row[] = input.source === 'real' ? actualRows(tx, from) : budgetRows(tx, from)
    if (!rows.length) throw new RuleError(`${from.name} no tiene ${input.source === 'real' ? 'movimientos' : 'presupuesto'} que copiar.`, 409, 'nothing_to_copy')
    const existing = budgetRows(tx, to)
    if (existing.length && !input.replace) {
      throw new RuleError(`${to.name} ya tiene presupuesto. Marque "Reemplazar" para sustituirlo.`, 409, 'budget_exists')
    }
    const size = periodsOfYear(to).length
    for (const r of existing) writeRow(tx, to, r, Array<string>(size).fill('0.00'))
    for (const r of rows) {
      const months = Array.from({ length: size }, (_, i) => raise(r.months[i] ?? '0.00', input.percent))
      writeRow(tx, to, { accountId: r.accountId, costCenterId: r.costCenterId }, months)
    }
    auditIn(tx, 'copiar_presupuesto', 'budget', to.id, {
      from: from.name, to: to.name, source: input.source, percent: input.percent, rows: rows.length,
      replaced: existing.map((r) => ({ account: r.code, costCenter: r.costCenterCode, months: r.months })),
    })
  })
  return getBudget(ctx, input.period)
}
