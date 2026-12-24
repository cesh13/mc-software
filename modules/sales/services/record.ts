import {
  addMoney, type CreditReason, type SaleCondition, type SaleCustomer, type SaleSeries, type SaleTotals, type SaleValues, type StockLine,
} from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { salDocuments as d, salLines as l } from '../schema.js'
import { auditIn, receivablesOf, required, SOURCE, stockOf, type Ctx } from '../lib/context.js'
import type { DteReceptor } from '@accounting/shared'
import { registerInBooks } from './books.js'
import type { CalcLine } from './calc.js'
import { issueDte } from './electronic.js'
import { postSale } from './posting.js'
import { nextNumber } from './series.js'

export type NewDocument = {
  series: SaleSeries; clientRef: string | null; date: string; time: string; partyId: string | null; customer: SaleCustomer
  receptor: DteReceptor | null; countryCode: string | null; condition: SaleCondition; creditDays: number; dueDate: string | null
  paymentCode: string; paymentRef: string | null; warehouseId: string | null; salespersonId: string | null; purchaseOrder: string | null
  original: { id: string } | null; reason: CreditReason | null; notes: string | null; vatRate: string
  lines: CalcLine[]; totals: SaleTotals; export: SaleValues['export']
  // Lines that move products, by position in `lines`.
  stock: { movementType: 'saleMovementTypeId' | 'returnMovementTypeId'; allowNegative: boolean; lines: { index: number; line: StockLine }[] } | null
}

const TYPE_LABEL = { saleMovementTypeId: 'el tipo de movimiento de venta', returnMovementTypeId: 'el tipo de movimiento de devolución' }

// Writes a document and everything it causes, in the caller's transaction: either
// inventory, entry, receivable, VAT book and electronic document exist, or none.
export function record(ctx: Ctx, n: NewDocument): string {
  const id = newId()
  const { type } = n.series
  const number = nextNumber(ctx, n.series.id)
  const costs = new Map<number, { movementId: string; unitCost: string; totalCost: string }>()
  if (n.stock?.lines.length) {
    const moved = stockOf(ctx).post({
      source: SOURCE, sourceRef: id, date: n.date, movementTypeId: required(ctx, n.stock.movementType, TYPE_LABEL[n.stock.movementType]),
      reference: `${type} ${number}`, allowNegative: n.stock.allowNegative, lines: n.stock.lines.map((x) => x.line),
    })
    for (const m of moved.movements) costs.set(n.stock.lines[m.lineIndex]!.index, m)
  }
  const receivables = receivablesOf(ctx)
  const charged = !!receivables && !!n.partyId
  const entryId = postSale(ctx, {
    id, type, number, date: n.date, customerName: n.customer.name, partyId: n.partyId, totals: n.totals, charged,
    lines: n.lines.map((x, k) => ({ item: x.item, amount: x.amount, net: x.net, cost: costs.get(k)?.totalCost ?? null })),
  })
  const now = nowIso()
  ctx.db.insert(d).values({
    id, empresaId: ctx.empresaId, seriesId: n.series.id, type, number, clientRef: n.clientRef, date: n.date, time: n.time, partyId: n.partyId,
    customerName: n.customer.name, customer: JSON.stringify(n.customer), condition: n.condition, dueDate: n.dueDate, paymentCode: n.paymentCode,
    paymentRef: n.paymentRef, warehouseId: n.warehouseId, salespersonId: n.salespersonId, purchaseOrder: n.purchaseOrder,
    originalId: n.original?.id ?? null, reason: n.reason, notes: n.notes, exportData: n.export && JSON.stringify(n.export), ...n.totals, totalCost: addMoney(...[...costs.values()].map((c) => c.totalCost)),
    vatRate: n.vatRate, entryId, createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  n.lines.forEach((x, k) => {
    const cost = costs.get(k)
    ctx.db.insert(l).values({
      id: newId(), empresaId: ctx.empresaId, documentId: id, lineNo: k + 1, itemId: x.item?.id ?? null, code: x.code, description: x.description,
      unitCode: x.unitCode, isService: x.isService, quantity: x.quantity, unitPrice: x.unitPrice, discountPct: x.discountPct, discount: x.discount,
      amount: x.amount, vat: x.vat, tax: x.tax, lotNo: x.lotNo, originalLineId: x.originalLineId, stockMovementId: cost?.movementId ?? null,
      unitCost: cost?.unitCost ?? null, totalCost: cost?.totalCost ?? null,
    }).run()
  })
  if (charged) {
    receivables.createCharge({
      source: SOURCE, sourceRef: id, partyId: n.partyId!, kind: type === 'NC' ? 'credit_note' : type === 'ND' ? 'debit_note' : 'invoice',
      taxKind: type === 'F' || type === 'E' ? type : 'C', number, date: n.date, dueDate: n.dueDate, total: n.totals.total,
      appliesToSourceRef: n.original?.id ?? null, salespersonId: n.salespersonId, entryId,
      cash: type !== 'NC' && n.condition === 'contado' ? { code: n.paymentCode, reference: n.paymentRef } : null,
    })
  }
  const dte = issueDte(ctx, {
    id, type, date: n.date, time: n.time, establishmentId: n.series.establishmentId, receptor: n.receptor, lines: n.lines, totals: n.totals,
    condition: n.condition, creditDays: n.creditDays, paymentCode: n.paymentCode, paymentRef: n.paymentRef, notes: n.notes,
    originalId: n.original?.id ?? null, export: n.export,
  })
  registerInBooks(ctx, {
    id, type, number, date: n.date, partyId: n.partyId, customer: n.customer, countryCode: n.countryCode, totals: n.totals, lines: n.lines, entryId, dte,
  })
  auditIn(ctx, 'emitir', 'venta', id, { type, number, total: n.totals.total, customer: n.customer.name, original: n.original?.id ?? null })
  return id
}
