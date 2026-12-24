import { Decimal } from 'decimal.js'
import { addMoney, toMoney, type PostLine, type SaleTotals, type SaleType } from '@accounting/shared'
import { fail, ledgerOf, receivablesOf, required, setting, SOURCE, type Ctx } from '../lib/context.js'
import type { ItemRow } from './items.js'

export type PostedLine = { item: ItemRow | null; amount: string; net: string; cost: string | null }
export type SaleToPost = {
  id: string; type: SaleType; number: string; date: string; customerName: string; totals: SaleTotals; lines: PostedLine[]
  partyId: string | null
  // Goes through accounts receivable; otherwise the money is in the till.
  charged: boolean
}

const TYPE_ACCOUNT = { C: 'salesAccountC', F: 'salesAccountF', E: 'salesAccountE' } as const
const LABELS: Record<SaleType, string> = { C: 'Crédito fiscal', F: 'Factura', E: 'Exportación', NC: 'Nota de crédito', ND: 'Nota de débito' }

function salesAccount(ctx: Ctx, type: SaleType, item: ItemRow | null): string {
  if (type === 'NC') return required(ctx, 'returnsAccountId', 'la cuenta de devoluciones y rebajas sobre ventas')
  if (item?.salesAccountId) return item.salesAccountId
  if (type === 'ND') return setting<string | null>(ctx, 'debitNoteAccountId') ?? required(ctx, 'salesAccountC', 'la cuenta de ventas de crédito fiscal')
  return required(ctx, TYPE_ACCOUNT[type], `la cuenta de ventas de ${LABELS[type].toLowerCase()}`)
}

// One entry per document, cost of sale included (modulos-y-orden §2.3). A credit
// note is the same entry with the sides turned around.
export function postSale(ctx: Ctx, s: SaleToPost): string | null {
  if (!setting<boolean>(ctx, 'postToGl')) return null
  const net = new Map<string, Decimal>() // debit positive
  const add = (account: string, amount: Decimal.Value) => net.set(account, (net.get(account) ?? new Decimal(0)).plus(amount))
  const sign = s.type === 'NC' ? -1 : 1
  const { totals: t } = s
  const amount = (v: string) => new Decimal(v).times(sign)
  if (!new Decimal(t.total).isZero()) {
    const ar = receivablesOf(ctx)
    add(
      s.charged && ar && s.partyId ? ar.accountFor(s.partyId)
        : s.charged ? required(ctx, 'receivableAccountId', 'la cuenta de clientes') : required(ctx, 'cashAccountId', 'la cuenta de caja'),
      amount(t.total),
    )
  }
  for (const l of s.lines) if (!new Decimal(l.net).isZero()) add(salesAccount(ctx, s.type, l.item), amount(l.net).neg())
  const side = (value: string, key: string, label: string, debit: boolean) => {
    if (!new Decimal(value).isZero()) add(required(ctx, key, label), debit ? amount(value) : amount(value).neg())
  }
  side(t.vat, 'vatAccountId', 'la cuenta de IVA débito fiscal', false)
  side(t.vatWithheld, 'vatWithheldAccountId', 'la cuenta de IVA retenido por clientes', true)
  side(t.vatPerceived, 'vatPerceivedAccountId', 'la cuenta de IVA percibido por pagar', false)
  side(addMoney(t.freight, t.insurance), 'freightAccountId', 'la cuenta de fletes y seguros cobrados', false)
  for (const { item, cost } of s.lines) {
    if (!cost || !item || new Decimal(cost).isZero()) continue
    if (!item.inventoryAccountId || !item.cogsAccountId) {
      throw fail(`El producto ${item.code} no tiene cuenta de inventario o de costo de venta (ni su grupo).`, 'item_account_missing')
    }
    add(item.cogsAccountId, amount(cost))
    add(item.inventoryAccountId, amount(cost).neg())
  }
  const lines: PostLine[] = [...net].filter(([, v]) => !v.isZero())
    .map(([accountId, v]) => ({ accountId, debit: v.gt(0) ? toMoney(v) : '0.00', credit: v.lt(0) ? toMoney(v.neg()) : '0.00' }))
  if (lines.length < 2) return null
  return ledgerOf(ctx).post({
    source: SOURCE, sourceRef: s.id, entryTypeId: required(ctx, 'entryTypeId', 'el tipo de partida de ventas'), date: s.date,
    concept: `${LABELS[s.type]} ${s.number} ${s.customerName}`.slice(0, 120), lines,
  }).entryId
}
