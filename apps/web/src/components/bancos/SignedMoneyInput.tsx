'use client'

import type { Money } from '@accounting/shared'
import { MoneyInput } from '@/components/ui/money-input'
import { Select } from '@/components/ui/form'

// A statement can be overdrawn: the amount is typed as always and the sign is chosen.
export function SignedMoneyInput({ value, onChange, disabled }: { value: Money; onChange: (v: Money) => void; disabled?: boolean }) {
  const negative = value.startsWith('-')
  const abs = value.replace('-', '')
  return (
    <div className="flex gap-2">
      <Select className="w-32" value={negative ? '-' : ''} disabled={disabled} aria-label="Signo del saldo" onChange={(e) => onChange(`${e.target.value}${abs}`)}>
        <option value="">A favor</option><option value="-">Sobregiro</option>
      </Select>
      <MoneyInput value={abs} disabled={disabled} aria-label="Saldo según el banco" onChange={(v) => onChange(`${negative ? '-' : ''}${v}`)} />
    </div>
  )
}
