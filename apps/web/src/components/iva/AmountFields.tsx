'use client'

import { ZERO, type TaxAmounts, type TaxAmountKey } from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { MoneyInput } from '@/components/ui/money-input'
import { HelpTip, useLabelHelp } from '@/components/help/HelpTip'
import { KINDS, type AmountField, type AmountGroup, type Kind } from './kinds'

type Props = { kind: Kind; amounts: TaxAmounts; total: string; readOnly: boolean; onChange: (key: TaxAmountKey, value: string) => void }

// Right side: the amounts, with the total the old screen kept in sight.
export function AmountFields({ kind, amounts, total, readOnly, onChange }: Props) {
  const box = (a: AmountField, label = a.label) => (
    <span className="block w-32">
      <MoneyInput aria-label={label} value={amounts[a.key] ?? ZERO} readOnly={readOnly} onChange={(v) => onChange(a.key, v)} />
    </span>
  )
  return (
    <div className="flex flex-col gap-3 rounded-md border border-gray-200 bg-gray-50 p-3">
      {KINDS[kind].groups.map((g, n) => <Group key={g.title ?? n} group={g} box={box} />)}
      <div className="flex items-center justify-between border-t border-gray-300 pt-2 text-sm font-semibold">
        <span>Total</span>
        <span className="tabular-nums" data-testid="total">{formatMoney(total)}</span>
      </div>
    </div>
  )
}

function Group({ group, box }: { group: AmountGroup; box: (a: AmountField, label?: string) => JSX.Element }) {
  return (
    <div>
      {group.title && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{group.title}</p>}
      {group.columns && (
        <div className="mb-1 flex justify-end gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          {group.columns.map((c) => <span key={c} className="w-32 text-right">{c}</span>)}
        </div>
      )}
      <div className="flex flex-col gap-1">
        {group.rows.map((r) => {
          const pair = Array.isArray(r) ? r : null
          const main = Array.isArray(r) ? r[0] : r
          return (
            <div key={main.key} className="flex items-center justify-between gap-2">
              <Label text={main.label} />
              <span className="flex shrink-0 gap-2">
                {box(main, pair ? `${main.label} internas` : undefined)}
                {pair && box(pair[1], `${pair[1].label} importaciones`)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Label({ text }: { text: string }) {
  const help = useLabelHelp(text)
  return (
    <span className="flex items-center gap-1 text-sm text-gray-700">
      {text}{help && <HelpTip label={text} text={help} />}
    </span>
  )
}
