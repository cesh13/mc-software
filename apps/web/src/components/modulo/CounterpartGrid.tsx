'use client'

import { Trash2 } from 'lucide-react'
import { isZeroMoney, ZERO, type Money } from '@accounting/shared'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { useAccounts } from '@/components/contabilidad/coa/use-coa'
import { useCostCenters } from '@/components/contabilidad/entries/use-gl-setup'
import { Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Td, Th } from '@/components/ui/table'

export type PartLine = { key: number; accountId: string | null; costCenterId: string; detail: string; debit: Money; credit: Money }

let seq = 0
export const partLine = (over: Partial<PartLine> = {}): PartLine =>
  ({ key: ++seq, accountId: null, costCenterId: '', detail: '', debit: ZERO, credit: ZERO, ...over })
export const isBlankPart = (l: PartLine) => !l.accountId && isZeroMoney(l.debit) && isZeroMoney(l.credit)

// Accounts where a document is applied. Choosing the account of an empty line
// fills in what is still missing, so one line usually needs no amount.
export function CounterpartGrid(p: {
  lines: PartLine[]
  onChange: (lines: PartLine[]) => void
  // What is missing to balance, and on which side.
  missing: { side: 'debit' | 'credit'; amount: Money }
  // A purchase only has amounts; a bank document has cargos and abonos.
  single?: string
}) {
  const { byId } = useAccounts()
  const centers = useCostCenters()
  const update = (key: number, patch: Partial<PartLine>) => {
    const next = p.lines.map((l) => (l.key === key ? { ...l, ...patch } : l))
    if (!isBlankPart(next[next.length - 1]!)) next.push(partLine())
    p.onChange(next)
  }
  const remove = (key: number) => {
    const next = p.lines.filter((l) => l.key !== key)
    p.onChange(next.length ? next : [partLine()])
  }
  function pick(l: PartLine, accountId: string | null) {
    const fill = accountId && isZeroMoney(l.debit) && isZeroMoney(l.credit) && !p.missing.amount.startsWith('-') ? { [p.missing.side]: p.missing.amount } : {}
    update(l.key, { accountId, ...fill, ...(accountId && byId.get(accountId)?.requiresCostCenter ? {} : { costCenterId: '' }) })
  }
  const amount = (l: PartLine, side: 'debit' | 'credit', label: string, n: number) => (
    <Td><MoneyInput value={l[side]} aria-label={`${label} línea ${n + 1}`} onChange={(v) =>
      update(l.key, { [side]: v, ...(isZeroMoney(v) ? {} : { [side === 'debit' ? 'credit' : 'debit']: ZERO }) })} /></Td>
  )
  return (
    <div className="rounded-md border border-gray-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <Th className="w-8">#</Th><Th className="w-64">Cuenta</Th><Th className="w-44">Centro de costo</Th><Th>Detalle</Th>
            {p.single ? <Th className="w-36 text-right">{p.single}</Th> : <><Th className="w-32 text-right">Cargo</Th><Th className="w-32 text-right">Abono</Th></>}
            <Th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {p.lines.map((l, n) => {
            const needsCenter = !!l.accountId && !!byId.get(l.accountId)?.requiresCostCenter
            return (
              <tr key={l.key}>
                <Td className="pt-3 text-xs text-gray-400">{n + 1}</Td>
                <Td><AccountPicker detailOnly value={l.accountId} ariaLabel={`Cuenta línea ${n + 1}`} onChange={(a) => pick(l, a?.id ?? null)} /></Td>
                <Td>
                  <Select value={l.costCenterId} disabled={!needsCenter} aria-label={`Centro de costo línea ${n + 1}`} onChange={(e) => update(l.key, { costCenterId: e.target.value })}>
                    <option value="">{needsCenter ? 'Elija…' : ''}</option>
                    {(centers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
                  </Select>
                </Td>
                <Td><Input value={l.detail} maxLength={200} aria-label={`Detalle línea ${n + 1}`} onChange={(e) => update(l.key, { detail: e.target.value })} /></Td>
                {p.single ? amount(l, 'debit', p.single, n) : <>{amount(l, 'debit', 'Cargo', n)}{amount(l, 'credit', 'Abono', n)}</>}
                <Td className="pt-2.5">
                  {!isBlankPart(l) && (
                    <button aria-label={`Quitar línea ${n + 1}`} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600" onClick={() => remove(l.key)}><Trash2 size={14} /></button>
                  )}
                </Td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
