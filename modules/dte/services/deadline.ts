import type { DteType } from '@accounting/shared'

const DAY = 86_400_000
const iso = (d: Date) => d.toISOString().slice(0, 10)

// Last day to invalidate, from the day Hacienda sealed the document (Manual
// Funcional): facturas and exports by months; the rest until the Nth business day
// of the next month. Holidays are not discounted, so the date is never late.
export function invalidationDeadline(type: DteType, sealedOn: string, rule: { months: number; businessDays: number }): string {
  const [y, m, day] = sealedOn.split('-').map(Number) as [number, number, number]
  if (type === '01' || type === '11') {
    const last = new Date(Date.UTC(y, m - 1 + rule.months + 1, 0)).getUTCDate()
    return iso(new Date(Date.UTC(y, m - 1 + rule.months, Math.min(day, last))))
  }
  let at = Date.UTC(y, m, 1)
  for (let left = rule.businessDays; ; at += DAY) {
    const weekday = new Date(at).getUTCDay()
    if (weekday !== 0 && weekday !== 6 && --left === 0) return iso(new Date(at))
  }
}
