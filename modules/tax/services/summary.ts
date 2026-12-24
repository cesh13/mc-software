import { ZERO, addMonths, lastDayOfPeriod, subMoney, type Money, type TaxSummary } from '@accounting/shared'
import type { LedgerPosting } from '@accounting/shared/server'
import { settingsOf, type Ctx } from '../lib/context.js'
import { consumerVat, incomeEntries } from './books.js'
import { entriesOf } from './entries-read.js'
import { sumOf } from './sums.js'

// Month at a glance to prepare the F07. Informative: it does not replace the
// declaration (no remanente, no proporcionalidad).
export function monthSummary(ctx: Ctx, period: string): TaxSummary {
  const purchases = entriesOf(ctx, 'compras', period, period)
  const sales = entriesOf(ctx, 'ventas_contribuyente', period, period)
  const consumer = entriesOf(ctx, 'ventas_consumidor', period, period)
  const income = incomeEntries(ctx, period, period)

  const debitSales = sumOf(sales, 'vat', 'thirdPartyVat')
  const debitConsumer = consumerVat(ctx, consumer).vat
  const credit = sumOf(purchases, 'internalVat', 'importVat')
  const collected = {
    withheld: sumOf([...sales, ...consumer], 'vatWithheld'),
    perceived: sumOf(purchases, 'vatPerceived'),
    advance: sumOf(purchases, 'vatAdvance'),
  }
  const minus = (from: Money, ...rest: Money[]) => rest.reduce((a, b) => subMoney(a, b), from)
  const debit = minus(debitSales, subMoney(ZERO, debitConsumer))
  return {
    period,
    lines: [
      { key: 'debitSales', label: 'Débito fiscal de ventas a contribuyentes', amount: debitSales },
      { key: 'debitConsumer', label: 'Débito fiscal de ventas a consumidor final', amount: debitConsumer },
      { key: 'credit', label: 'Crédito fiscal de compras', amount: credit },
      { key: 'withheld', label: 'Retención 1 % que le hicieron', amount: collected.withheld },
      { key: 'perceived', label: 'Percepción 1 % que le hicieron', amount: collected.perceived },
      { key: 'advance', label: 'Anticipo a cuenta 2 % que le cobraron', amount: collected.advance },
      { key: 'withheldByUs', label: 'Retención 1 % que usted hizo (por enterar)', amount: sumOf(purchases, 'vatWithheld') },
      { key: 'withheldFullByUs', label: 'Retención 13 % que usted hizo (por enterar)', amount: sumOf(purchases, 'vatWithheldFull') },
      { key: 'perceivedByUs', label: 'Percepción 1 % que usted hizo (por enterar)', amount: sumOf(sales, 'vatPerceived') },
      { key: 'advanceByUs', label: 'Anticipo a cuenta 2 % que usted cobró (por enterar)', amount: sumOf(sales, 'vatAdvance') },
      { key: 'excludedVat', label: 'IVA 13 % retenido a sujetos excluidos (por enterar)', amount: sumOf(purchases, 'excludedVat') },
      { key: 'income', label: 'Renta retenida (por enterar en el F14)', amount: sumOf(income, 'incomeTaxWithheld') },
    ],
    estimated: minus(debit, credit, collected.withheld, collected.perceived, collected.advance),
    gl: glControl(ctx, period, credit, debit),
    counts: {
      compras: purchases.length, ventas_contribuyente: sales.length, ventas_consumidor: consumer.length, renta_retenida: income.length,
    },
  }
}

// VAT of the books against the movement of the accounts in the month.
function glControl(ctx: Ctx, period: string, credit: Money, debit: Money): TaxSummary['gl'] {
  const settings = settingsOf(ctx)
  const accounts = [
    { id: settings.get<string | null>('tax', 'vatCreditAccountId'), label: 'IVA crédito fiscal', book: credit, creditSide: false },
    { id: settings.get<string | null>('tax', 'vatDebitAccountId'), label: 'IVA débito fiscal', book: debit, creditSide: true },
  ].filter((a): a is typeof a & { id: string } => !!a.id)
  const ledger = accounts.length ? ctx.services.get<LedgerPosting>('ledger', ctx) : null
  if (!ledger) return []
  const ids = accounts.map((a) => a.id)
  const end = ledger.balances(ids, lastDayOfPeriod(period))
  const start = ledger.balances(ids, lastDayOfPeriod(addMonths(period, -1)))
  return accounts.map((a) => {
    const moved = subMoney(end.get(a.id) ?? ZERO, start.get(a.id) ?? ZERO)
    const amount = a.creditSide ? subMoney(ZERO, moved) : moved
    return { label: a.label, book: a.book, ledger: amount, difference: subMoney(a.book, amount) }
  })
}
