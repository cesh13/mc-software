import { lastDayOfPeriod } from '@accounting/shared'

const DAY = 86_400_000
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

export const addDays = (iso: string, n: number): string => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10)
export const maxDate = (a: string, b: string): string => (a > b ? a : b)
export const minDate = (a: string, b: string): string => (a < b ? a : b)

// Calendar days, both ends included; 0 when `to` is before `from`.
export const daysInclusive = (from: string, to: string): number =>
  to < from ? 0 : Math.round((utc(to) - utc(from)) / DAY) + 1

export const overlapDays = (aFrom: string, aTo: string, bFrom: string, bTo: string): number =>
  daysInclusive(maxDate(aFrom, bFrom), minDate(aTo, bTo))

// Days of a range inside one month when every month has 30: the last day counts
// as the 30th, so a fortnight is always 15 days.
export function days30(from: string, to: string): number {
  if (to < from) return 0
  const d1 = Math.min(Number(from.slice(8)), 30)
  const d2 = to === lastDayOfPeriod(to.slice(0, 7)) ? 30 : Number(to.slice(8))
  return Math.max(0, d2 - d1 + 1)
}

// Completed years of service on `at` (the anniversary itself completes the year).
export function fullYears(from: string, at: string): number {
  const years = Number(at.slice(0, 4)) - Number(from.slice(0, 4))
  return Math.max(0, at.slice(5) >= from.slice(5) ? years : years - 1)
}

export function periodWindow(period: string, fortnight: 0 | 1 | 2): { dateFrom: string; dateTo: string } {
  return {
    dateFrom: fortnight === 2 ? `${period}-16` : `${period}-01`,
    dateTo: fortnight === 1 ? `${period}-15` : lastDayOfPeriod(period),
  }
}
