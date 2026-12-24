import type { FaAsset, FaCategory, Party } from '@accounting/shared'
import { noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { monthsFromYears, YEARS_ERROR, yearsText } from '../format'

export const ACCOUNTS = [
  ['assetAccountId', 'Cuenta del activo'],
  ['accumAccountId', 'Cuenta de depreciación acumulada'],
  ['expenseAccountId', 'Cuenta de gasto por depreciación'],
  ['lossAccountId', 'Cuenta de pérdida'],
] as const
type AccountKey = (typeof ACCOUNTS)[number][0]

export type AssetValues = Record<AccountKey, string | null> & {
  code: string; name: string; categoryId: string; locationId: string; custodianId: string; costCenterId: string
  supplier: SupplierValue
  model: string; serial: string; warranty: string; notes: string
  acquisitionDate: string; inServiceDate: string; acquisitionCost: string; salvageValue: string
  isDepreciable: boolean; years: string
  // Depreciated before this system.
  hasOpening: boolean; openingAccumulated: string; openingInstallments: string; openingPeriod: string
}

export function valuesOf(a: FaAsset | null, today: string): AssetValues {
  return {
    code: a?.code ?? '', name: a?.name ?? '', categoryId: a?.categoryId ?? '', locationId: a?.locationId ?? '',
    custodianId: a?.custodianId ?? '', costCenterId: a?.costCenterId ?? '',
    // The picker only needs what identifies the supplier.
    supplier: a?.supplierId
      ? { text: a.supplierCode ?? '', party: { id: a.supplierId, code: a.supplierCode, name: a.supplierName } as Party }
      : noSupplier,
    model: a?.model ?? '', serial: a?.serial ?? '', warranty: a?.warranty ?? '', notes: a?.notes ?? '',
    acquisitionDate: a?.acquisitionDate ?? today, inServiceDate: a?.inServiceDate ?? '',
    acquisitionCost: a?.acquisitionCost ?? '0.00', salvageValue: a?.salvageValue ?? '0.00',
    isDepreciable: a?.isDepreciable ?? true, years: yearsText(a?.usefulLifeMonths),
    assetAccountId: a?.assetAccountId ?? null, accumAccountId: a?.accumAccountId ?? null,
    expenseAccountId: a?.expenseAccountId ?? null, lossAccountId: a?.lossAccountId ?? null,
    hasOpening: !!a?.openingPeriod, openingAccumulated: a?.openingAccumulated ?? '0.00',
    openingInstallments: a?.openingInstallments ? String(a.openingInstallments) : '',
    openingPeriod: a?.openingPeriod ?? today.slice(0, 7),
  }
}

// What the API takes. Throws the message to show when a field cannot be read.
export function inputOf(v: AssetValues): Record<string, unknown> {
  if (v.supplier.text.trim() && !v.supplier.party) throw new Error('Elija el proveedor de la lista o deje el campo vacío.')
  if (!v.categoryId) throw new Error('Elija la clasificación.')
  if (!v.acquisitionDate) throw new Error('Escriba la fecha de compra.')
  const months = v.isDepreciable ? monthsFromYears(v.years) : null
  if (months === undefined) throw new Error(YEARS_ERROR)
  const installments = v.openingInstallments.trim()
  if (v.hasOpening && installments && !/^\d{1,4}$/.test(installments)) throw new Error('Las cuotas ya aplicadas deben ser un número entero.')
  const { supplier, years: _years, hasOpening, ...rest } = v
  return {
    ...rest,
    supplierId: supplier.party?.id ?? null, inServiceDate: v.inServiceDate || null, usefulLifeMonths: months,
    openingAccumulated: hasOpening ? v.openingAccumulated : '0.00',
    openingInstallments: hasOpening && installments ? Number(installments) : null,
    openingPeriod: hasOpening ? v.openingPeriod : null,
  }
}

const fromCategory = (c: FaCategory) => ({
  assetAccountId: c.assetAccountId, accumAccountId: c.accumAccountId, expenseAccountId: c.expenseAccountId, lossAccountId: c.lossAccountId,
})

// Picking a category fills what is empty. `conflict` = it would change accounts already
// chosen, which the user decides.
export function applyCategory(v: AssetValues, c: FaCategory): { values: AssetValues; conflict: boolean } {
  const suggested = fromCategory(c)
  const values = { ...v, categoryId: c.id, years: v.years || yearsText(c.defaultLifeMonths) }
  let conflict = false
  for (const [key] of ACCOUNTS) {
    if (!suggested[key]) continue
    if (!v[key]) values[key] = suggested[key]
    else if (v[key] !== suggested[key]) conflict = true
  }
  return { values, conflict }
}

export function takeCategoryAccounts(v: AssetValues, c: FaCategory): AssetValues {
  const values = { ...v }
  for (const [key, id] of Object.entries(fromCategory(c)) as [AccountKey, string | null][]) if (id) values[key] = id
  return values
}
