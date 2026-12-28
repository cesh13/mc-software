import { and, asc, eq } from 'drizzle-orm'
import type { z } from 'zod'
import { ZERO, addMoney, type IncomeCode, type IncomeReportRow, type incomeCodeInput } from '@accounting/shared'
import { nowIso } from '@accounting/shared/server'
import { taxIncomeCodes as i } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { incomeEntries } from './books.js'
import { signed } from './sums.js'

export function listIncomeCodes(ctx: Ctx): IncomeCode[] {
  return ctx.db.select({ code: i.code, name: i.name, rate: i.rate, isActive: i.isActive }).from(i)
    .where(eq(i.empresaId, ctx.empresaId)).orderBy(asc(i.code)).all()
}

export function saveIncomeCode(ctx: Ctx, v: z.output<typeof incomeCodeInput>): IncomeCode {
  inTx(ctx, (tx) => {
    const before = tx.db.select().from(i).where(and(eq(i.empresaId, tx.empresaId), eq(i.code, v.code))).get()
    const values = { ...v, updatedAt: nowIso() }
    tx.db.insert(i).values({ empresaId: tx.empresaId, ...values })
      .onConflictDoUpdate({ target: [i.empresaId, i.code], set: values }).run()
    auditIn(tx, before ? 'modificar' : 'crear', 'codigo_ingreso', v.code, { before: before ?? null, after: v })
  })
  return v
}

// Renta withheld in the year by person and income code, month by month: the
// figures of the F14 (monthly) and the F910 (yearly).
export function incomeByPerson(ctx: Ctx, year: string): IncomeReportRow[] {
  const map = new Map<string, IncomeReportRow>()
  for (const r of incomeEntries(ctx, `${year}-01`, `${year}-12`)) {
    const who = r.partyNit ?? r.partyDui ?? r.partyNrc ?? r.partyId ?? r.partyName ?? ''
    const key = `${who}|${r.incomeCode ?? ''}`
    let row = map.get(key)
    if (!row) {
      row = {
        key, name: r.partyName ?? '', nit: r.partyNit, dui: r.partyDui, incomeCode: r.incomeCode, base: ZERO, withheld: ZERO,
        monthsBase: Array<string>(12).fill(ZERO), monthsWithheld: Array<string>(12).fill(ZERO),
      }
      map.set(key, row)
    }
    const m = Number(r.period.slice(5)) - 1
    const base = signed(r, ...(r.book === 'renta_retenida' ? ['incomeBase' as const] : ['excludedAmount' as const, 'internalTaxable' as const]))
    const withheld = signed(r, 'incomeTaxWithheld')
    row.monthsBase[m] = addMoney(row.monthsBase[m]!, base)
    row.monthsWithheld[m] = addMoney(row.monthsWithheld[m]!, withheld)
    row.base = addMoney(row.base, base)
    row.withheld = addMoney(row.withheld, withheld)
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
}
