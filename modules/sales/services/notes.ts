import { Decimal } from 'decimal.js'
import { and, asc, eq, inArray } from 'drizzle-orm'
import {
  addMoney, compareMoney, isZeroMoney, subMoney, toMoney, type CreditNoteValues, type DebitNoteValues, type SaleTotals, type TaxRates,
} from '@accounting/shared'
import { taxRatesAt } from '@accounting/shared/server'
import { salDocuments as d, salLines as l } from '../schema.js'
import { fail, inTx, localNow, partiesOf, receivablesOf, setting, settingsOf, type Ctx } from '../lib/context.js'
import { calculate, type CalcLine } from './calc.js'
import { buyerOf } from './customer.js'
import { addDays, assertDate, openSeries, sentBefore } from './issue.js'
import { itemsById } from './items.js'
import { record, type NewDocument } from './record.js'

export type DocRow = typeof d.$inferSelect
export type LineRow = typeof l.$inferSelect

export function documentRow(ctx: Ctx, id: string): DocRow {
  const row = ctx.db.select().from(d).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!row) throw fail('El documento no existe.', 'not_found', 404)
  return row
}
export const linesOf = (ctx: Ctx, documentId: string): LineRow[] =>
  ctx.db.select().from(l).where(and(eq(l.empresaId, ctx.empresaId), eq(l.documentId, documentId))).orderBy(asc(l.lineNo)).all()

// Units returned and amount credited of each original line by notes in force.
export function creditedOf(ctx: Ctx, lineIds: string[]) {
  const by = new Map<string, { returned: Decimal; amount: string }>()
  if (!lineIds.length) return by
  const rows = ctx.db.select({ line: l, reason: d.reason }).from(l).innerJoin(d, eq(d.id, l.documentId))
    .where(and(eq(l.empresaId, ctx.empresaId), inArray(l.originalLineId, lineIds), eq(d.status, 'emitido'), eq(d.type, 'NC'))).all()
  for (const { line, reason } of rows) {
    const prev = by.get(line.originalLineId!) ?? { returned: new Decimal(0), amount: '0.00' }
    by.set(line.originalLineId!, { returned: reason === 'rebaja' ? prev.returned : prev.returned.plus(line.quantity), amount: addMoney(prev.amount, line.amount) })
  }
  return by
}

function correctable(ctx: Ctx, originalId: string, date: string): DocRow {
  const doc = documentRow(ctx, originalId)
  if (doc.type !== 'C') throw fail('Las notas de crédito y débito corrigen comprobantes de crédito fiscal. Una factura se corrige anulándola.', 'original_type')
  if (doc.status !== 'emitido') throw fail(`El documento ${doc.number} está anulado.`, 'original_void')
  if (date < doc.date) throw fail('La fecha de la nota no puede ser anterior a la del documento que corrige.', 'date_before_document', 400)
  return doc
}

function common(ctx: Ctx, original: DocRow, v: { clientRef?: string; date: string; notes: string | null }) {
  const party = partiesOf(ctx).fiscal(ctx.db, original.partyId!)!
  const buyer = buyerOf(party)
  return {
    party, base: {
      clientRef: v.clientRef ?? null, date: v.date, time: localNow().time, partyId: party.id, customer: buyer.snapshot, receptor: buyer.receptor,
      countryCode: null, paymentCode: original.paymentCode, paymentRef: null, salespersonId: original.salespersonId, purchaseOrder: original.purchaseOrder,
      original: { id: original.id }, notes: v.notes, vatRate: original.vatRate, export: null,
    } satisfies Partial<NewDocument>,
  }
}

const NO_EXTRAS = { withholdingRate: '0', perceptionRate: '0' }

// A note follows its original: the 1 % goes back in proportion only if it was charged.
function originalExtras(original: DocRow, totals: SaleTotals): SaleTotals {
  const share = (charged: string) => (isZeroMoney(charged) || isZeroMoney(original.taxable) ? '0.00'
    : totals.taxable === original.taxable ? charged : toMoney(new Decimal(charged).times(totals.taxable).div(original.taxable)))
  const vatWithheld = share(original.vatWithheld)
  const vatPerceived = share(original.vatPerceived)
  return { ...totals, vatWithheld, vatPerceived, total: subMoney(addMoney(totals.total, vatPerceived), vatWithheld) }
}

export function createCreditNote(ctx: Ctx, v: CreditNoteValues): string {
  const sent = sentBefore(ctx, v.clientRef)
  if (sent) return sent
  assertDate(ctx, v.date)
  const series = openSeries(ctx, v.seriesId, ['NC'])
  const original = correctable(ctx, v.originalId, v.date)
  const sources = new Map(linesOf(ctx, original.id).map((x) => [x.id, x]))
  if (new Set(v.lines.map((x) => x.lineId)).size !== v.lines.length) throw fail('Hay una línea repetida en la nota.', 'line_repeated', 400)
  const credited = creditedOf(ctx, [...sources.keys()])
  const items = itemsById(ctx, [...sources.values()].flatMap((x) => x.itemId ?? []))
  const returns = v.reason !== 'rebaja'
  const drafts = v.lines.map((x) => {
    const from = sources.get(x.lineId)
    if (!from) throw fail('La línea no es del documento que se corrige.', 'line_invalid', 400)
    const before = credited.get(from.id)
    const left = new Decimal(from.quantity).minus(returns ? before?.returned ?? 0 : 0)
    if (left.lt(x.quantity)) throw fail(`${from.description}: quedan ${left} por devolver.`, 'return_exceeds')
    if (!returns && !x.unitPrice) throw fail(`${from.description}: indique cuánto se rebaja por unidad.`, 'amount_required', 400)
    // With its own price the discount is already in it.
    const priced = x.unitPrice ? { unitPrice: x.unitPrice, discountPct: '0' } : { unitPrice: from.unitPrice, discountPct: from.discountPct }
    return {
      item: items.get(from.itemId!) ?? null, code: from.code, description: from.description, unitCode: from.unitCode, isService: from.isService,
      quantity: x.quantity, ...priced, tax: from.tax, lotNo: from.lotNo, originalLineId: from.id,
    }
  })
  const rates: TaxRates = { ...taxRatesAt(settingsOf(ctx), original.date), ...NO_EXTRAS, vatRate: original.vatRate }
  const calc = calculate(ctx, drafts, { type: 'NC', rates, customerIsLarge: false })
  assertWithinOriginal(calc.lines, sources, credited)
  const totals = originalExtras(original, calc.totals)
  if (isZeroMoney(totals.total)) throw fail('La nota queda en cero.', 'zero_total', 400)
  const { base } = common(ctx, original, v)
  const damaged = v.reason === 'averia' || v.reason === 'vencimiento' ? setting<string | null>(ctx, 'damagedWarehouseId') : null
  const warehouseId = damaged ?? original.warehouseId
  return inTx(ctx, (tx) => record(tx, {
    ...base, series, condition: original.condition, creditDays: 0, dueDate: null, warehouseId, reason: v.reason, lines: calc.lines, totals,
    stock: returns ? {
      movementType: 'returnMovementTypeId', allowNegative: false,
      lines: calc.lines.flatMap((x, index) => {
        const from = sources.get(x.originalLineId!)!
        return from.stockMovementId ? [{
          index, line: {
            itemId: from.itemId!, warehouseId: warehouseId!, direction: 'in' as const, quantity: x.quantity, lotNo: from.lotNo,
            returnOfMovementId: from.stockMovementId,
          },
        }] : []
      }),
    } : null,
  }))
}

function assertWithinOriginal(lines: CalcLine[], sources: Map<string, LineRow>, credited: ReturnType<typeof creditedOf>): void {
  for (const x of lines) {
    const from = sources.get(x.originalLineId!)!
    const left = subMoney(from.amount, credited.get(from.id)?.amount ?? '0')
    if (compareMoney(x.amount, left) > 0) throw fail(`${from.description}: solo quedan ${left} por acreditar. Baje la cantidad o el precio.`, 'credit_exceeds')
  }
}

export function createDebitNote(ctx: Ctx, v: DebitNoteValues): string {
  const sent = sentBefore(ctx, v.clientRef)
  if (sent) return sent
  assertDate(ctx, v.date)
  const series = openSeries(ctx, v.seriesId, ['ND'])
  const original = correctable(ctx, v.originalId, v.date)
  const { base } = common(ctx, original, v)
  const rates: TaxRates = { ...taxRatesAt(settingsOf(ctx), v.date), ...NO_EXTRAS, vatRate: original.vatRate }
  const { lines, totals } = calculate(ctx, v.lines.map((x) => ({
    item: null, code: null, description: x.description, unitCode: '99', isService: true, quantity: '1', unitPrice: x.amount, discountPct: '0',
    tax: x.tax, lotNo: null, originalLineId: null,
  })), { type: 'ND', rates, customerIsLarge: false })
  const receivables = receivablesOf(ctx)
  // With receivables the amount is owed; without it, it is collected on the spot.
  const creditDays = receivables ? receivables.terms(original.partyId!).creditDays : 0
  return inTx(ctx, (tx) => record(tx, {
    ...base, series, condition: receivables ? 'credito' : 'contado', creditDays, dueDate: addDays(v.date, creditDays), warehouseId: null,
    reason: null, lines, totals, stock: null,
  }))
}

