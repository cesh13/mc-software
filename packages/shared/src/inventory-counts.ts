// Physical counts (toma física): count by warehouse and date, adjusted on approval. Browser-safe.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { optionalText, qtyText, type Qty } from './inventory.js'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD).')
const optionalId = z.string().trim().transform((v) => (v === '' ? null : v)).nullish()

export const countInput = z.object({
  date,
  warehouseId: z.string().min(1, 'Elija la bodega.'),
  groupId: optionalId,
  // Also list active products without stock in the warehouse.
  includeZero: z.boolean().default(false),
  notes: optionalText(250),
})
export type CountInput = z.input<typeof countInput>

// `id` = a line already on the sheet; without it, a product found while counting.
// A null quantity means "not counted": the line is never adjusted.
export const countLinesInput = z.object({
  lines: z.array(z.object({
    id: z.string().optional(),
    itemId: z.string().min(1, 'Elija el producto.'),
    lotNo: optionalText(30),
    expiresOn: date.nullish(),
    countedQty: qtyText('Cantidad contada')
      .refine((v) => new Decimal(v).gte(0), 'La cantidad contada no puede ser negativa.').nullable(),
  })).min(1, 'No hay líneas que grabar.').max(5000),
})
export type CountLinesInput = z.input<typeof countLinesInput>

export const INV_COUNT_STATUSES = ['abierta', 'aprobada', 'descartada'] as const
export type InvCountStatus = (typeof INV_COUNT_STATUSES)[number]
export const INV_COUNT_STATUS_LABELS: Record<InvCountStatus, string> = {
  abierta: 'Abierta', aprobada: 'Aprobada', descartada: 'Descartada',
}

export type InvCountSummary = {
  id: string; number: string; date: string; warehouseId: string; warehouseCode: string; warehouseName: string
  groupCode: string | null; notes: string | null; status: InvCountStatus; approvedAt: string | null
}
export type InvCountLine = {
  id: string; lineNo: number; itemId: string; itemCode: string; itemName: string; unit: string
  lotNo: string | null; expiresOn: string | null
  // Stock at the count's date: live while open, frozen when approved.
  systemQty: Qty; countedQty: Qty | null
  // counted - system; null when not counted.
  difference: Qty | null
}
export type InvCountDocument = { id: string; typeCode: string; number: string }
export type InvCount = InvCountSummary & {
  inDocument: InvCountDocument | null; outDocument: InvCountDocument | null; lines: InvCountLine[]
}
