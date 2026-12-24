// Request/response contracts for fixed assets (docs/legacy/afijo64). Browser-safe.
import { z } from 'zod'
import { compareMoney, isMoney, toMoney, type Money } from './money.js'
import { isIsoDate, isPeriod } from './period.js'

export const FA_NAMESPACE = 'fixed-assets'

// One entry line per account and cost center, or two lines per asset as the legacy did.
export const FA_POST_MODES = ['agrupada', 'por_activo'] as const
export type FaPostMode = (typeof FA_POST_MODES)[number]

// `depreciado` is derived (nothing left to depreciate), never stored.
export const FA_STATUSES = ['vigente', 'depreciado', 'retirado'] as const
export type FaStatus = (typeof FA_STATUSES)[number]
export const FA_STATUS_LABELS: Record<FaStatus, string> = {
  vigente: 'Vigente', depreciado: 'Totalmente depreciado', retirado: 'Retirado',
}

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Escriba ${label}.`).max(max, `${label} admite hasta ${max} caracteres.`)
const optText = (max: number) =>
  z.string().trim().max(max, `Admite hasta ${max} caracteres.`).transform((v) => (v === '' ? null : v)).nullish()
const optId = z.string().trim().transform((v) => (v === '' ? null : v)).nullish()
const code = text('el código', 10).transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9ÁÉÍÓÚÑ._/-]+$/.test(v), 'El código solo admite letras, dígitos y . _ / -')
const isoDate = (label: string) => z.string().refine(isIsoDate, `${label}: fecha inválida.`)
const amount = (label: string) => z.string().trim()
  .refine((v) => isMoney(v) && !v.startsWith('-'), `${label}: monto inválido.`).transform((v) => toMoney(v))
const months = z.number().int('La vida útil va en meses enteros.')
  .min(1, 'La vida útil debe ser de al menos un mes.').max(1200, 'La vida útil admite hasta 100 años.')

// ── Catalogs ────────────────────────────────────────────────────────────

export const faCategoryInput = z.object({
  code, name: text('el nombre', 70),
  assetAccountId: optId, accumAccountId: optId, expenseAccountId: optId, lossAccountId: optId,
  defaultLifeMonths: months.nullish(),
})
export const faLocationInput = z.object({ code, name: text('el nombre', 70), notes: optText(250) })
export const faCustodianInput = z.object({
  code, name: text('el nombre', 50), address: optText(100), phone: optText(25), notes: optText(150),
})

type Stored = { id: string; isActive: boolean }
export type FaCategory = Stored & {
  code: string; name: string; assetAccountId: string | null; accumAccountId: string | null
  expenseAccountId: string | null; lossAccountId: string | null; defaultLifeMonths: number | null
}
export type FaLocation = Stored & { code: string; name: string; notes: string | null }
export type FaCustodian = Stored & {
  code: string; name: string; address: string | null; phone: string | null; notes: string | null
}

// ── Assets ──────────────────────────────────────────────────────────────

const assetFields = z.object({
  code, name: text('el nombre', 80),
  categoryId: z.string().min(1, 'Elija la clasificación.'),
  locationId: optId, custodianId: optId, costCenterId: optId, supplierId: optId,
  model: optText(40), serial: optText(40), warranty: optText(35), notes: optText(1000),
  acquisitionDate: isoDate('Fecha de compra'),
  // Empty = the acquisition date (P24).
  inServiceDate: isoDate('Fecha de puesta en servicio').nullish(),
  acquisitionCost: amount('Valor de la compra').refine((v) => compareMoney(v, 0) > 0, 'El valor de la compra debe ser mayor que cero.'),
  salvageValue: amount('Valor residual'),
  isDepreciable: z.boolean(),
  usefulLifeMonths: months.nullish(),
  // Empty on create = the category's account.
  assetAccountId: optId, accumAccountId: optId, expenseAccountId: optId, lossAccountId: optId,
  // Depreciation before this system: amount, installments it covers and last month included.
  openingAccumulated: amount('Depreciación acumulada anterior'),
  openingInstallments: z.number().int().min(0).max(1200).nullish(),
  openingPeriod: z.string().refine(isPeriod, 'Mes inválido.').nullish(),
})
export const faAssetInput = assetFields.extend({
  salvageValue: assetFields.shape.salvageValue.default('0.00'),
  isDepreciable: z.boolean().default(true),
  openingAccumulated: assetFields.shape.openingAccumulated.default('0.00'),
})
export const faAssetUpdate = assetFields.partial().extend({
  // Needed to change cost, residual or life once the asset has depreciation.
  confirmRecalc: z.boolean().optional(),
})
export type FaAssetInput = z.input<typeof faAssetInput>

export const faRetireInput = z.object({ date: isoDate('Fecha de retiro'), reason: text('el motivo', 200) })

export const faAssetListQuery = z.object({
  q: z.string().trim().optional(), categoryId: z.string().optional(),
  inactive: z.enum(['0', '1']).optional(),
})

export type FaAsset = {
  id: string; code: string; name: string; isActive: boolean; status: FaStatus
  categoryId: string; categoryCode: string; categoryName: string
  locationId: string | null; locationCode: string | null; locationName: string | null
  custodianId: string | null; custodianCode: string | null; custodianName: string | null
  costCenterId: string | null; costCenterCode: string | null
  supplierId: string | null; supplierCode: string | null; supplierName: string | null
  model: string | null; serial: string | null; warranty: string | null; notes: string | null
  acquisitionDate: string; inServiceDate: string | null
  acquisitionCost: Money; salvageValue: Money; isDepreciable: boolean; usefulLifeMonths: number | null
  assetAccountId: string | null; accumAccountId: string | null; expenseAccountId: string | null; lossAccountId: string | null
  openingAccumulated: Money; openingInstallments: number; openingPeriod: string | null
  retiredOn: string | null; retiredReason: string | null
  // Computed, never stored.
  depreciable: Money; monthly: Money; accumulated: Money; bookValue: Money; remaining: Money
  installments: number; lastPeriod: string | null
}

export type FaScheduleRow = {
  period: string; amount: Money; accumulated: Money; bookValue: Money
  // Posted lines carry their entry; the others are the projection.
  posted: boolean; installmentNo: number; entryLabel: string | null
}
export type FaSchedule = { asset: FaAsset; rows: FaScheduleRow[] }
