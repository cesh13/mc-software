import { and, eq } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import type { SaleType, SaleValues } from '@accounting/shared'
import { taxRatesAt } from '@accounting/shared/server'
import { salDocuments as d } from '../schema.js'
import { fail, inTx, localNow, periodsOf, receivablesOf, setting, settingsOf, type Ctx } from '../lib/context.js'
import { calculate, saleDrafts } from './calc.js'
import { resolveBuyer, type Buyer } from './customer.js'
import { itemsById } from './items.js'
import { record } from './record.js'
import { getSeries } from './series.js'

export const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10)

// The screen sends the same clientRef when it retries: the sale is not repeated.
export function sentBefore(ctx: Ctx, clientRef: string | undefined): string | null {
  if (!clientRef) return null
  return ctx.db.select({ id: d.id }).from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.clientRef, clientRef))).get()?.id ?? null
}

export function openSeries(ctx: Ctx, id: string, types: string[]) {
  const series = getSeries(ctx, id)
  if (!series.isActive) throw fail(`La serie ${series.code} está inactiva.`, 'series_inactive')
  if (!types.includes(series.type)) throw fail(`La serie ${series.code} no es para este tipo de documento.`, 'series_type', 400)
  return series
}

export function assertDate(ctx: Ctx, date: string): void {
  if (date > localNow().date) throw fail('La fecha no puede ser posterior a hoy.', 'future_date', 400)
  periodsOf(ctx).assertOpen(date, ['sales'])
}

function assertCredit(ctx: Ctx, buyer: Buyer, total: string, v: SaleValues): void {
  if (v.condition !== 'credito') return
  const receivables = receivablesOf(ctx)
  if (!receivables) throw fail('Para vender al crédito active el módulo de Cuentas por cobrar.', 'receivables_off')
  if (!buyer.party) throw fail('Para vender al crédito elija un cliente registrado.', 'party_required', 400)
  const check = receivables.creditCheck({ partyId: buyer.party.id, amount: total, date: v.date })
  if (check.level === 'bloqueo') throw fail(check.messages.join(' '), 'credit_blocked')
  if (check.level === 'aviso' && !v.acceptCreditWarning) throw fail(check.messages.join(' '), 'credit_warning')
}

// Only a factura can go without its customer's document, and only below a limit.
function assertIdentified(ctx: Ctx, type: SaleType, buyer: Buyer, total: string): void {
  if (type !== 'F' || buyer.receptor?.docNumber) return
  const limit = setting<string>(ctx, 'identifyBuyerFrom')
  if (new Decimal(total).gte(limit)) throw fail(`Una factura de ${limit} o más debe llevar el nombre y el documento del cliente.`, 'buyer_required', 400)
}

// What the document would be, without saving it: the screen shows these totals.
export function previewSale(ctx: Ctx, v: SaleValues) {
  const series = openSeries(ctx, v.seriesId, ['C', 'F', 'E'])
  const buyer = resolveBuyer(ctx, series.type, v)
  const items = itemsById(ctx, v.lines.map((l) => l.itemId))
  const rates = taxRatesAt(settingsOf(ctx), v.date)
  const calc = calculate(ctx, saleDrafts(items, v, series.type, buyer.terms?.isExempt ?? false), {
    type: series.type, rates, customerIsLarge: buyer.party?.isLargeTaxpayer ?? false,
    ...(series.type === 'E' && v.export ? { freight: v.export.freight, insurance: v.export.insurance } : {}),
  })
  return { series, buyer, rates, ...calc }
}

export function createSale(ctx: Ctx, v: SaleValues): string {
  const sent = sentBefore(ctx, v.clientRef)
  if (sent) return sent
  assertDate(ctx, v.date)
  const { series, buyer, rates, lines, totals } = previewSale(ctx, v)
  assertIdentified(ctx, series.type, buyer, totals.total)
  assertCredit(ctx, buyer, totals.total, v)
  const creditDays = v.condition === 'credito' ? v.creditDays ?? buyer.terms?.creditDays ?? 0 : 0
  return inTx(ctx, (tx) => record(tx, {
    series, clientRef: v.clientRef ?? null, date: v.date, time: localNow().time, partyId: buyer.party?.id ?? null, customer: buyer.snapshot,
    receptor: buyer.receptor, countryCode: buyer.party?.countryCode ?? null, condition: v.condition, creditDays, dueDate: addDays(v.date, creditDays),
    paymentCode: v.paymentCode, paymentRef: v.paymentRef, warehouseId: v.warehouseId, purchaseOrder: v.purchaseOrder,
    salespersonId: v.salespersonId ?? buyer.terms?.salespersonId ?? null, original: null, reason: null, notes: v.notes, vatRate: rates.vatRate,
    lines, totals, export: series.type === 'E' ? v.export : null,
    stock: {
      movementType: 'saleMovementTypeId', allowNegative: v.allowNegative,
      lines: lines.flatMap((l, index) => (l.isService ? [] : [{
        index, line: { itemId: l.item!.id, warehouseId: v.warehouseId, direction: 'out' as const, quantity: l.quantity, lotNo: l.lotNo },
      }])),
    },
  }))
}
