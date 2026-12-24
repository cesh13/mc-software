// Contracts of the period and warning reports (legacy kardex3, inrmovi1, inrexis1, inrvence).
import { z } from 'zod'
import type { InvDirection, Qty } from './inventory.js'
import { isIsoDate } from './period.js'

const date = z.string().refine(isIsoDate, 'Fecha inválida (AAAA-MM-DD).')

export const movementSummaryQuery = z.object({
  from: date, to: date, warehouseId: z.string().optional(), groupId: z.string().optional(),
})
// Values are '' for users who may not see costs.
export type MovementTypeTotal = {
  typeId: string; typeCode: string; typeName: string; direction: InvDirection
  documents: number; quantity: Qty; value: string
}
export type MovementItemTotal = {
  itemId: string; itemCode: string; itemName: string; unit: string; groupCode: string | null
  openingQty: Qty; inQty: Qty; outQty: Qty; closingQty: Qty
  openingValue: string; inValue: string; outValue: string; closingValue: string
}
export type MovementSummary = {
  byType: MovementTypeTotal[]
  byItem: MovementItemTotal[]
  totals: { openingValue: string; inValue: string; outValue: string; closingValue: string }
}

export const STOCK_ALERTS = ['bajo_minimo', 'sobre_maximo', 'en_cero', 'negativa', 'sin_salidas'] as const
export type StockAlert = (typeof STOCK_ALERTS)[number]
export const STOCK_ALERT_LABELS: Record<StockAlert, string> = {
  bajo_minimo: 'Abajo del mínimo', sobre_maximo: 'Arriba del máximo', en_cero: 'Existencia en cero',
  negativa: 'Existencia negativa', sin_salidas: 'Sin salidas recientes',
}
const days = (fallback: string) => z.string().regex(/^\d{1,4}$/, 'Escriba los días con números.').default(fallback).transform(Number)

export const stockAlertQuery = z.object({
  at: date, alert: z.enum(STOCK_ALERTS), groupId: z.string().optional(),
  days: days('90'), // only for sin_salidas
})
// Stock of the whole empresa: minimum and maximum belong to the product, not to a warehouse.
export type StockAlertRow = {
  itemId: string; itemCode: string; itemName: string; unit: string; groupCode: string | null
  quantity: Qty; minQty: Qty | null; maxQty: Qty | null
  // What to buy to reach the maximum (or the minimum when there is no maximum); null when nothing is missing.
  suggested: Qty | null
  lastIn: string | null; lastOut: string | null
}

export const expiryQuery = z.object({
  at: date, days: days('90'), warehouseId: z.string().optional(), groupId: z.string().optional(),
})
export type ExpiryRow = {
  itemId: string; itemCode: string; itemName: string; unit: string; groupCode: string | null
  warehouseCode: string; lotNo: string; expiresOn: string; daysLeft: number; quantity: Qty
}
