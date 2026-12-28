import type { LegalSummary, LegalSummaryRow } from '@accounting/shared'
import type { Ctx } from '../lib/context.js'
import { fullName } from './employees.js'
import { byEmployee, ofKeys, ofLine, paidLines, total } from './history.js'

const AMOUNTS = ['gross', 'taxBase', 'isss', 'afp', 'renta', 'isssEmployer', 'afpEmployer', 'incaf', 'net'] as const

// Legal deductions and employer contributions by employee, for one or more months.
export function legalSummary(ctx: Ctx, from: string, to: string): LegalSummary {
  const rows = byEmployee(paidLines(ctx, from, to)).map((g): LegalSummaryRow => {
    const emp = g[0]!.employee
    return {
      employeeId: emp.id, code: emp.code, name: fullName(emp), pension: emp.pension, gross: ofLine(g, 'gross'),
      taxBase: ofLine(g, 'taxBase'), isss: ofKeys(g, 'ISSS'), afp: ofKeys(g, 'AFP'), renta: ofKeys(g, 'RENTA'),
      isssEmployer: ofKeys(g, 'ISSSP'), afpEmployer: ofKeys(g, 'AFPP'), incaf: ofKeys(g, 'INCAF'), net: ofLine(g, 'net'),
    }
  })
  const totals = Object.fromEntries(AMOUNTS.map((k) => [k, total(rows.map((x) => x[k]))])) as LegalSummary['totals']
  return { from, to, rows, totals }
}
