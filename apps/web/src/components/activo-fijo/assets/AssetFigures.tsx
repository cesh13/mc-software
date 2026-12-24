import { compareMoney, isZeroMoney, monthlyDepreciation, subMoney } from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { annualPercent, monthsFromYears } from '../format'
import type { AssetValues } from './asset-values'

export function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-500">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
}

// Read-only amounts that follow what is being typed.
export function AssetFigures({ v }: { v: Pick<AssetValues, 'acquisitionCost' | 'salvageValue' | 'years'> }) {
  const months = monthsFromYears(v.years) ?? null
  const valid = !isZeroMoney(v.acquisitionCost) && compareMoney(v.salvageValue, v.acquisitionCost) < 0
  const monthly = valid && months
    ? monthlyDepreciation({ cost: v.acquisitionCost, salvage: v.salvageValue, lifeMonths: months, anchorAccumulated: '0.00', anchorInstallments: 0 })
    : null
  return (
    <dl className="flex flex-col gap-1 rounded-md bg-blue-50/60 p-2 text-sm">
      <Figure label="Valor a depreciar" value={valid ? formatMoney(subMoney(v.acquisitionCost, v.salvageValue)) : ''} />
      <Figure label="Cuotas (meses)" value={months ? String(months) : ''} />
      <Figure label="Cuota mensual" value={formatMoney(monthly)} />
      <Figure label="Porcentaje anual" value={annualPercent(months)} />
    </dl>
  )
}
