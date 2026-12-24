'use client'

import { addMoney, compareMoney, ZERO, type ApOpenDocument, type Money } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { todayIso } from '@/components/inventario/format'
import { SectionTitle } from '@/components/modulo/detail'
import { cx } from '@/components/ui/button'
import { MoneyInput } from '@/components/ui/money-input'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'

// Pending documents of the supplier: mark one to pay all of it, or write a part.
export function PaymentsGrid({ documents, payments, total, onChange }: {
  documents: ApOpenDocument[]; payments: Map<string, Money>; total: Money
  onChange: (next: Map<string, Money>, total: Money) => void
}) {
  const today = todayIso()
  const set = (id: string, amount: Money) => {
    const next = new Map(payments).set(id, amount)
    onChange(next, addMoney(...documents.map((x) => next.get(x.id) ?? 0)))
  }
  if (!documents.length) return <p className="mb-3 text-sm text-gray-500">Este proveedor no tiene comprobantes con saldo.</p>
  return (
    <div className="mb-3">
      <SectionTitle>Comprobantes por pagar</SectionTitle>
      <Table aria-label="Comprobantes por pagar">
        <thead>
          <tr>
            <Th className="w-10" /><Th className="w-20">Tipo</Th><Th>Número</Th><Th className="w-28">Fecha</Th><Th className="w-28">Vence</Th>
            <Th className="w-28 text-right">Total</Th><Th className="w-28 text-right">Saldo</Th><Th className="w-36 text-right">Abono</Th>
          </tr>
        </thead>
        <tbody>
          {documents.map((x) => {
            const amount = payments.get(x.id) ?? ZERO
            return (
              <tr key={x.id}>
                <Td><input type="checkbox" aria-label={`Pagar ${x.number}`} checked={compareMoney(amount, 0) > 0} onChange={(e) => set(x.id, e.target.checked ? x.balance : ZERO)} /></Td>
                <Td className="font-mono text-xs">{x.typeCode}</Td><Td>{x.number}</Td><Td>{formatDate(x.issueDate)}</Td>
                <Td className={cx(!!x.dueDate && x.dueDate < today && 'text-red-700')}>{formatDate(x.dueDate)}</Td>
                <MoneyTd value={x.total} /><MoneyTd value={x.balance} />
                <Td><MoneyInput value={amount} aria-label={`Abono a ${x.number}`} className={cx(compareMoney(amount, x.balance) > 0 && 'border-red-500')} onChange={(v) => set(x.id, v)} /></Td>
              </tr>
            )
          })}
          <tr><Td colSpan={7} className="text-right font-semibold">Total que paga</Td><Td className="text-right font-semibold tabular-nums">{formatMoney(total)}</Td></tr>
        </tbody>
      </Table>
    </div>
  )
}
