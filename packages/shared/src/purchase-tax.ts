// Totals and due date of a purchase document: pure functions shared by the screen
// and the server (docs/sistema/modulos-y-orden.md §2.4). The taxes come from tax-calc.
import { Decimal } from 'decimal.js'
import { toMoney, type Money } from './money.js'

type Amounts = {
  taxable: string; exempt: string; vat: string; vatWithheld: string; vatPerceived: string; incomeTax: string; otherCharge: string
}

// What the supplier is owed (legacy §9.2, true for its 204 documents).
export function purchaseTotal(a: Amounts): Money {
  return toMoney(new Decimal(a.taxable).plus(a.exempt).plus(a.vat).minus(a.vatWithheld)
    .plus(a.vatPerceived).minus(a.incomeTax).plus(a.otherCharge))
}
// What goes to expense or inventory accounts.
export function purchaseCost(a: Pick<Amounts, 'taxable' | 'exempt' | 'otherCharge'>): Money {
  return toMoney(new Decimal(a.taxable).plus(a.exempt).plus(a.otherCharge))
}

const DAY = 86_400_000
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY)
}
// The Friday of that week; a Saturday or Sunday moves to the next one.
export function nextFriday(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, (5 - day + 7) % 7)
}
export function purchaseDueDate(received: string, creditDays: number, onFriday: boolean): string {
  const due = addDays(received, creditDays)
  return onFriday ? nextFriday(due) : due
}
