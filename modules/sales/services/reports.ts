import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { addMoney, SALE_TYPE_LABELS, subMoney, type Money, type SaleReportRow } from '@accounting/shared'
import { salDocuments as d, salLines as l } from '../schema.js'
import type { Ctx } from '../lib/context.js'

export const REPORT_GROUPS = ['documento', 'dia', 'cliente', 'vendedor', 'producto'] as const
export type ReportGroup = (typeof REPORT_GROUPS)[number]

// Sales in force of a range. Credit notes subtract.
const documents = (ctx: Ctx, from: string, to: string) =>
  ctx.db.select().from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.status, 'emitido'), gte(d.date, from), lte(d.date, to)))
    .orderBy(asc(d.date), asc(d.number)).all()

type Sum = Omit<SaleReportRow, 'cost' | 'profit'> & { cost: Money }
type Part = { taxable: Money; exempt: Money; vat: Money; total: Money; cost: Money }

function collect() {
  const rows = new Map<string, Sum>()
  return {
    rows,
    add(key: string, label: string, negative: boolean, p: Part) {
      const r = rows.get(key) ?? { key, label, count: 0, taxable: '0.00', exempt: '0.00', vat: '0.00', total: '0.00', cost: '0.00' }
      const op = negative ? subMoney : addMoney
      rows.set(key, {
        ...r, count: r.count + 1, taxable: op(r.taxable, p.taxable), exempt: op(r.exempt, p.exempt), vat: op(r.vat, p.vat),
        total: op(r.total, p.total), cost: op(r.cost, p.cost),
      })
    },
  }
}

function byProduct(ctx: Ctx, from: string, to: string) {
  const out = collect()
  const rows = ctx.db.select({ l, type: d.type }).from(l).innerJoin(d, eq(d.id, l.documentId))
    .where(and(eq(l.empresaId, ctx.empresaId), eq(d.status, 'emitido'), gte(d.date, from), lte(d.date, to))).all()
  for (const { l: x, type } of rows) {
    const net = type === 'F' ? subMoney(x.amount, x.vat) : x.amount
    const taxed = x.tax === 'gravado'
    out.add(x.itemId ?? 'otros', x.code ? `${x.code} ${x.description}` : 'Otros cargos', type === 'NC', {
      taxable: taxed ? net : '0.00', exempt: taxed ? '0.00' : net, vat: x.vat, total: addMoney(net, x.vat), cost: x.totalCost ?? '0.00',
    })
  }
  return out.rows
}

export function salesReport(ctx: Ctx, from: string, to: string, group: ReportGroup): SaleReportRow[] {
  let rows: Map<string, Sum>
  if (group === 'producto') rows = byProduct(ctx, from, to)
  else {
    const out = collect()
    for (const x of documents(ctx, from, to)) {
      const [key, label] = group === 'documento' ? [x.type, SALE_TYPE_LABELS[x.type]] : group === 'dia' ? [x.date, x.date]
        : group === 'cliente' ? [x.partyId ?? x.customerName, x.customerName]
          // The screen puts the name: salespeople belong to accounts-receivable.
          : [x.salespersonId ?? '', x.salespersonId ?? 'Sin vendedor']
      out.add(key, label, x.type === 'NC', { taxable: x.taxable, exempt: addMoney(x.exempt, x.nonSubject), vat: x.vat, total: x.total, cost: x.totalCost })
    }
    rows = out.rows
  }
  const cost = ctx.can('sal.cost.view')
  const list = [...rows.values()].map(({ cost: c, ...r }) => (cost ? { ...r, cost: c, profit: subMoney(addMoney(r.taxable, r.exempt), c) } : r))
  return group === 'dia' ? list : list.sort((a, b) => a.label.localeCompare(b.label, 'es'))
}
