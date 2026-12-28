import { compareMoney, isZeroMoney, monthlyDepreciation, subMoney, type FaAsset } from '@accounting/shared'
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

type Typed = Pick<AssetValues, 'acquisitionCost' | 'salvageValue' | 'years'>

// Same rule as the API: once there are installments, a change spreads what is left over
// the months that remain; without changes the amount stays.
function monthlyOf(v: Typed, months: number, asset: FaAsset | null): string {
  const posted = asset !== null && asset.installments > 0
  if (posted && asset.usefulLifeMonths === months && compareMoney(asset.acquisitionCost, v.acquisitionCost) === 0
    && compareMoney(asset.salvageValue, v.salvageValue) === 0) return asset.monthly
  return monthlyDepreciation({
    cost: v.acquisitionCost, salvage: v.salvageValue, lifeMonths: months,
    anchorAccumulated: posted ? asset.accumulated : '0.00', anchorInstallments: posted ? asset.installments : 0,
  })
}

// Read-only amounts that follow what is being typed.
export function AssetFigures({ v, asset }: { v: Typed; asset: FaAsset | null }) {
  const months = monthsFromYears(v.years) ?? null
  const valid = !isZeroMoney(v.acquisitionCost) && compareMoney(v.salvageValue, v.acquisitionCost) < 0
  const monthly = valid && months && months > (asset?.installments ?? 0) ? monthlyOf(v, months, asset) : null
  return (
    <dl className="flex flex-col gap-1 rounded-md bg-blue-50/60 p-2 text-sm">
      <Figure label="Valor a depreciar" value={valid ? formatMoney(subMoney(v.acquisitionCost, v.salvageValue)) : ''} />
      <Figure label="Cuotas (meses)" value={months ? String(months) : ''} />
      <Figure label="Cuota mensual" value={formatMoney(monthly)} />
      <Figure label="Porcentaje anual" value={annualPercent(months)} />
    </dl>
  )
}
