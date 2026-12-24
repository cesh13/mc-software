// Useful life is stored in months and shown in years, as the old system did.

export function yearsText(months: number | null | undefined): string {
  if (!months) return ''
  return String(Math.round((months / 12) * 100) / 100)
}

// '5' → 60, '2.5' → 30; '' → null. Undefined when it is not a whole number of months.
export function monthsFromYears(text: string): number | null | undefined {
  const clean = text.trim().replace(',', '.')
  if (clean === '') return null
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(clean)) return undefined
  const months = Math.round(Number(clean) * 12)
  // Two decimals are enough for any number of months (1 month = 0.08 years).
  return months >= 1 && yearsText(months) === String(Number(clean)) ? months : undefined
}
export const YEARS_ERROR = 'Escriba los años de vida útil, por ejemplo 5 o 2.5 (deben dar meses completos).'

export const annualPercent = (months: number | null): string => (months ? `${Math.round((1200 / months) * 100) / 100} %` : '')
