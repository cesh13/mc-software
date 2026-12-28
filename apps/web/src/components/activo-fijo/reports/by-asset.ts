import { addMoney, type FaDepreciationRow } from '@accounting/shared'

export type AssetTotal = { assetId: string; code: string; name: string; category: string; installments: number; total: string }

// One row per asset, in the order of the report (by code).
export function byAsset(rows: FaDepreciationRow[]): AssetTotal[] {
  const out = new Map<string, AssetTotal>()
  for (const r of rows) {
    const t = out.get(r.assetId) ?? { assetId: r.assetId, code: r.assetCode, name: r.assetName, category: r.categoryName, installments: 0, total: '0.00' }
    out.set(r.assetId, { ...t, installments: t.installments + r.installments, total: addMoney(t.total, r.amount) })
  }
  return [...out.values()]
}
