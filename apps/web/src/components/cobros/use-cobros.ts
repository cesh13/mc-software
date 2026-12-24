'use client'

import { addMoney, compareMoney, isZeroMoney, subMoney, ZERO, type ArDocKind, type ArDocument, type Money } from '@accounting/shared'
import { useApi } from '@/lib/use-api'

export const AR = '/api/accounts-receivable'
export const isCredit = (kind: ArDocKind) => kind === 'credit_note' || kind === 'credit'

// What a customer still owes, the oldest first.
export function usePending(partyId: string | null | undefined) {
  const list = useApi<ArDocument[]>(`${AR}/documents`, { partyId: partyId ?? undefined }, { enabled: !!partyId })
  const due = (d: ArDocument) => d.dueDate ?? d.date
  const data = partyId ? list.data?.filter((d) => !isCredit(d.kind)).sort((x, y) => due(x).localeCompare(due(y)) || x.number.localeCompare(y.number)) : undefined
  return { ...list, data }
}

export type Applied = Record<string, Money>
export const sumApplied = (a: Applied): Money => addMoney(ZERO, ...Object.values(a).filter(Boolean))
export const toApplications = (a: Applied) => Object.entries(a).filter(([, v]) => v && !isZeroMoney(v)).map(([documentId, amount]) => ({ documentId, amount }))

// Pays the oldest documents first until the amount runs out.
export function spread(amount: Money, docs: ArDocument[]): Applied {
  let left = amount || ZERO
  const out: Applied = {}
  for (const d of docs) {
    if (isZeroMoney(left)) break
    const part = compareMoney(left, d.balance) < 0 ? left : d.balance
    out[d.id] = part
    left = subMoney(left, part)
  }
  return out
}
