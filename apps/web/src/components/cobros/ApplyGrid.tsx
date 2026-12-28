'use client'

import { compareMoney, isZeroMoney, subMoney, ZERO, type ArDocument, type Money } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { Button, cx } from '@/components/ui/button'
import { MoneyInput } from '@/components/ui/money-input'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { todayIso } from '@/components/inventario/format'
import { spread, sumApplied, type Applied } from './use-cobros'

// Pending documents of the customer and how much of `amount` goes to each one.
export function ApplyGrid({ docs, amount, value, onChange }: { docs: ArDocument[]; amount: Money; value: Applied; onChange: (v: Applied) => void }) {
  const used = sumApplied(value)
  const left = subMoney(amount || ZERO, used)
  const over = compareMoney(left, ZERO) < 0
  const today = todayIso()
  if (!docs.length) return <p className="py-3 text-sm text-gray-600">El cliente no tiene documentos pendientes. El monto quedará a su favor.</p>
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => onChange(spread(amount, docs))}>Repartir al más antiguo</Button>
        <Button size="sm" onClick={() => onChange({})}>Quitar todo</Button>
        <span className="ml-auto text-sm">Aplicado: <b className="tabular-nums">{formatMoney(used)}</b></span>
        <span className={cx('text-sm', over && 'text-red-700')}>{over ? 'Se pasa por' : 'Queda a favor'}: <b className="tabular-nums">{formatMoney(left.replace('-', ''))}</b></span>
      </div>
      <Table aria-label="Documentos pendientes">
        <thead><tr><Th className="w-28">Documento</Th><Th className="w-24">Fecha</Th><Th className="w-24">Vence</Th><Th>Concepto</Th><Th className="w-28 text-right">Saldo</Th><Th className="w-32 text-right">Aplicar</Th></tr></thead>
        <tbody>
          {docs.map((d) => {
            const mine = value[d.id] ?? ''
            const late = (d.dueDate ?? d.date) < today
            return (
              <tr key={d.id}>
                <Td className="font-mono text-xs">{d.number}</Td><Td>{formatDate(d.date)}</Td>
                <Td className={cx(late && 'text-red-700')}>{formatDate(d.dueDate ?? d.date)}{late && <span className="sr-only"> (vencido)</span>}</Td>
                <Td>{d.concept}</Td>
                <Td className="text-right">
                  <button type="button" className="tabular-nums text-blue-700 underline" title="Aplicar todo el saldo" onClick={() => onChange({ ...value, [d.id]: d.balance })}>{formatMoney(d.balance)}</button>
                </Td>
                <Td><MoneyInput aria-label={`Aplicar a ${d.number}`} value={mine} className={cx(!!mine && !isZeroMoney(mine) && compareMoney(mine, d.balance) > 0 && 'border-red-500')} onChange={(v) => onChange({ ...value, [d.id]: v })} /></Td>
              </tr>
            )
          })}
        </tbody>
        <tfoot><tr><Td colSpan={4} className="font-semibold">Total</Td><MoneyTd bold showZero value={docs.reduce((n, d) => sumApplied({ n, d: d.balance }), ZERO)} /><MoneyTd bold showZero value={used} /></tr></tfoot>
      </Table>
    </div>
  )
}
