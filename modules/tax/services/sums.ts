import { ZERO, addMoney, subMoney, taxDocumentType, type Money, type TaxAmountKey } from '@accounting/shared'
import type { EntryRow } from './entries-read.js'

export type Key = TaxAmountKey | 'total'

export const isCredit = (r: Pick<EntryRow, 'documentTypeCode'>) => taxDocumentType(r.documentTypeCode)?.sign === -1

// Signed value: a nota de crédito subtracts.
export function signed(r: EntryRow, ...keys: Key[]): Money {
  const v = addMoney(...keys.map((k) => r[k]))
  return isCredit(r) ? subMoney(ZERO, v) : v
}
export const sumOf = (rows: EntryRow[], ...keys: Key[]): Money => addMoney(ZERO, ...rows.map((r) => signed(r, ...keys)))

export function addAll(rows: Record<string, Money>[], keys: readonly string[]): Record<string, Money> {
  return Object.fromEntries(keys.map((k) => [k, addMoney(ZERO, ...rows.map((r) => r[k] ?? ZERO))]))
}
