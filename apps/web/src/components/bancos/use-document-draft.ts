'use client'

import { useState } from 'react'
import {
  addMoney, calcLiof, isZeroMoney, subMoney, ZERO, type ApOpenDocument, type BankAccount, type BankDocument, type Money, type Party, type TransactionType,
} from '@accounting/shared'
import { noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { isBlankPart, partLine, type PartLine } from '@/components/modulo/CounterpartGrid'
import { BANK_API, useModuleQuery } from '@/components/modulo/use-module'
import { todayIso } from '@/components/inventario/format'
import { useBankAccounts, useTransactionTypes } from './CatalogScreens'

type Header = {
  accountId: string; typeId: string; number: string; date: string; amount: Money; payeeName: string; concept: string
  destAccountId: string; postDatedFor: string
}

function initial(doc: BankDocument | null, accountId: string): Header {
  return doc
    ? {
        accountId: doc.accountId, typeId: doc.typeId, number: doc.number, date: doc.date, amount: doc.amount, payeeName: doc.payeeName ?? '',
        concept: doc.concept, destAccountId: doc.destAccountId ?? '', postDatedFor: doc.postDatedFor ?? '',
      }
    : { accountId, typeId: '', number: '', date: todayIso(), amount: ZERO, payeeName: '', concept: '', destAccountId: '', postDatedFor: '' }
}

// State of the document being captured, and what follows from it.
export function useDocumentDraft(doc: BankDocument | null, defaultAccountId: string) {
  const [h, setH] = useState(() => initial(doc, defaultAccountId))
  const [supplier, setSupplier] = useState<SupplierValue>(() =>
    doc?.partyId ? { text: doc.partyName ?? '', party: { id: doc.partyId, name: doc.partyName ?? '' } as Party } : noSupplier)
  const [lines, setLines] = useState<PartLine[]>(() => [
    ...(doc?.manualLines ?? []).map((l) => partLine({ ...l, costCenterId: l.costCenterId ?? '' })), partLine(),
  ])
  const [payments, setPayments] = useState<Map<string, Money>>(() => new Map(doc?.payments.map((x) => [x.documentId, x.amount])))
  // Null while the suggested tax has not been touched.
  const [liofTyped, setLiofTyped] = useState<Money | null>(doc ? doc.liofAmount : null)
  const accounts = useBankAccounts()
  const types = useTransactionTypes()
  const type: TransactionType | undefined = types.data?.find((t) => t.id === h.typeId)
  const account: BankAccount | undefined = accounts.data?.find((a) => a.id === h.accountId)
  const outgoing = type?.direction === 'out'
  const rates = useModuleQuery<{ rate: string; threshold: string }>(`${BANK_API}/documents/liof`, { at: h.date }, !!h.date)
  const open = useModuleQuery<{ active: boolean; documents: ApOpenDocument[] }>(
    `${BANK_API}/documents/payables/${supplier.party?.id ?? ''}`, {}, outgoing && !!supplier.party && !h.destAccountId)

  const usesLiof = !!rates.data && !isZeroMoney(rates.data.rate) && outgoing && !account?.liofExempt && !h.destAccountId
  const liof = !outgoing ? ZERO : liofTyped ?? (usesLiof ? calcLiof(h.amount, rates.data!.rate, rates.data!.threshold) : ZERO)
  // While it is modified, a document still has what it pays: add it back to the balance.
  const payable = (open.data?.documents ?? []).map((x) => ({ ...x, balance: addMoney(x.balance, doc?.payments.find((y) => y.documentId === x.id)?.amount ?? 0) }))
  for (const x of doc?.payments ?? []) {
    if (supplier.party?.id === doc?.partyId && !payable.some((y) => y.id === x.documentId)) {
      payable.push({ id: x.documentId, typeCode: x.typeCode, number: x.number, issueDate: '', dueDate: '', total: x.amount, balance: x.amount })
    }
  }
  const paid = outgoing && supplier.party && !h.destAccountId ? [...payments].filter(([id, v]) => !isZeroMoney(v) && payable.some((x) => x.id === id)) : []
  const used = lines.filter((l) => !isBlankPart(l))
  const debit = addMoney(...used.map((l) => l.debit), ...paid.map(([, v]) => v), ...(h.destAccountId ? [h.amount] : []), liof, outgoing ? 0 : h.amount)
  const credit = addMoney(...used.map((l) => l.credit), outgoing ? addMoney(h.amount, liof) : 0)
  const difference = subMoney(debit, credit)
  const missing = outgoing ? { side: 'debit' as const, amount: subMoney(credit, debit) } : { side: 'credit' as const, amount: difference }

  function build(): Record<string, unknown> | string {
    if (!h.accountId) return 'Elija la cuenta bancaria.'
    if (!type) return 'Elija la operación.'
    if (!h.date) return 'Escriba la fecha (dd/mm/aaaa).'
    if (isZeroMoney(h.amount)) return 'Escriba el monto.'
    if (type.kind === 'check' && !h.payeeName.trim()) return 'Escriba a nombre de quién va el cheque.'
    if (supplier.text.trim() && !supplier.party) return 'Elija el proveedor de la lista o deje el campo vacío.'
    const incomplete = used.findIndex((l) => !l.accountId || (isZeroMoney(l.debit) && isZeroMoney(l.credit)))
    if (incomplete >= 0) return `Contrapartida, línea ${incomplete + 1}: elija la cuenta y escriba el monto.`
    if (!isZeroMoney(difference)) return `La partida no cuadra por ${difference.replace('-', '')}. Complete la contrapartida.`
    return {
      ...h, number: h.number.trim() || undefined, destAccountId: h.destAccountId || null, liofAmount: liof, partyId: supplier.party?.id ?? null,
      payments: paid.map(([documentId, amount]) => ({ documentId, amount })),
      lines: used.map(({ accountId, costCenterId, detail, debit: d, credit: c }) => ({ accountId, costCenterId: costCenterId || null, detail, debit: d, credit: c })),
    }
  }
  return {
    h, set: (patch: Partial<Header>) => setH((cur) => ({ ...cur, ...patch })), supplier, setSupplier, lines, setLines, payments, setPayments,
    accounts: accounts.data ?? [], types: types.data ?? [], type, account, outgoing, usesLiof, liof, setLiof: setLiofTyped, payable,
    payablesActive: open.data?.active, paidTotal: addMoney(...paid.map(([, v]) => v)), totals: { debit, credit, difference }, missing, build,
  }
}
