import { asc, eq } from 'drizzle-orm'
import { addMoney, isZeroMoney, purchaseCost, subMoney, ZERO, type Money, type PostLine } from '@accounting/shared'
import type { Ctx } from '@accounting/shared/server'
import { apCostLines as c, apDocumentTypes as t, apStockLines as s } from '../schema.js'
import { fail, requirePayableAccount, setting, stockOf, supplierRow, type DocRow } from './common.js'

export const costLinesOf = (ctx: Ctx, id: string) => ctx.db.select().from(c).where(eq(c.documentId, id)).orderBy(asc(c.lineNo)).all()
export const stockLinesOf = (ctx: Ctx, id: string) => ctx.db.select().from(s).where(eq(s.documentId, id)).orderBy(asc(s.lineNo)).all()

type Problem = (message: string, code: string) => string | null

function taxAccount(ctx: Ctx, key: string, label: string, missing: Problem): string | null {
  return setting<string | null>(ctx, key) ?? missing(`Falta elegir la cuenta de ${label} (Cuentas por pagar › Configuración).`, 'tax_account_missing')
}

function inventoryLines(ctx: Ctx, doc: DocRow, missing: Problem) {
  const lines = stockLinesOf(ctx, doc.id)
  if (!lines.length) return []
  const accounts = stockOf(ctx)?.accountsOf([...new Set(lines.map((l) => l.itemId))])
  const totals = new Map<string | null, Money>()
  for (const l of lines) {
    const id = accounts?.get(l.itemId)?.inventory ?? missing('Un producto no tiene cuenta de inventario (ni su grupo).', 'item_account_missing')
    totals.set(id, addMoney(totals.get(id) ?? 0, l.total))
  }
  return [...totals].map(([accountId, amount]) => ({ accountId, costCenterId: null, detail: 'Mercadería', amount }))
}

// The entry of a purchase; a credit note is its mirror. `strict` false is for
// showing it before it is complete: what is missing comes as a null account.
export function documentEntry(ctx: Ctx, doc: DocRow, strict: true): PostLine[]
export function documentEntry(ctx: Ctx, doc: DocRow, strict: false): (Omit<PostLine, 'accountId'> & { accountId: string | null })[]
export function documentEntry(ctx: Ctx, doc: DocRow, strict: boolean) {
  const missing: Problem = (message, code) => {
    if (strict) throw fail(message, 409, code)
    return null
  }
  const type = ctx.db.select({ code: t.code }).from(t).where(eq(t.id, doc.typeId)).get()!
  const reference = `${type.code} ${doc.number} ${supplierRow(ctx, doc.partyId).name}`.slice(0, 200)
  const lines: (Omit<PostLine, 'accountId'> & { accountId: string | null })[] = []
  const add = (accountId: string | null, amount: Money, debit: boolean, detail = reference, costCenterId: string | null = null) => {
    if (isZeroMoney(amount)) return
    const onDebit = debit === (doc.effect === 'increase')
    lines.push({ accountId, costCenterId, detail: detail || reference, debit: onDebit ? amount : ZERO, credit: onDebit ? ZERO : amount })
  }
  const costs = [...costLinesOf(ctx, doc.id), ...inventoryLines(ctx, doc, missing)]
  const pending = subMoney(purchaseCost(doc), addMoney(...costs.map((x) => x.amount)))
  for (const x of costs) add(x.accountId, x.amount, true, x.detail, x.costCenterId)
  if (!isZeroMoney(pending)) {
    missing(`El comprobante ${type.code} ${doc.number} no tiene completa la distribución del costo: faltan ${pending}.`, 'costs_unbalanced')
    add(null, pending, true, 'Pendiente de distribuir')
  }
  const tax = (amount: Money, key: string, label: string, debit: boolean) => {
    if (!isZeroMoney(amount)) add(taxAccount(ctx, key, label, missing), amount, debit)
  }
  tax(doc.vat, 'vatAccountId', 'IVA crédito fiscal', true)
  tax(doc.vatPerceived, 'vatPerceivedAccountId', 'IVA percibido', true)
  tax(doc.vatWithheld, 'vatWithheldAccountId', 'IVA retenido', false)
  tax(doc.incomeTax, 'incomeTaxAccountId', 'renta retenida', false)
  add(strict ? requirePayableAccount(ctx, doc) : doc.payableAccountId, doc.total, false)
  return lines
}
