// Contract `stock` (docs/sistema/contratos.md §3): how other modules move inventory.
import type { Money } from './money.js'
import type { Qty } from './inventory.js'

// Modules that own a document that moves stock. Inventory's own documents
// (adjustments, transfers, counts) do not use the contract.
export const STOCK_SOURCES = ['ventas', 'compras', 'produccion'] as const
export type StockSource = (typeof STOCK_SOURCES)[number]
export type StockRef = { source: StockSource; sourceRef: string }

export type StockLine = {
  itemId: string
  warehouseId: string
  // Must be the direction of the movement type.
  direction: 'in' | 'out'
  quantity: Qty
  // Required on 'in' unless it is a return. Salidas are valued by inventory.
  unitCost?: string | null
  // Exact value of an entrada when the document states it (an invoice line): it is
  // kept to the cent and the unit cost is derived from it.
  totalCost?: Money | null
  lotNo?: string | null
  expiresOn?: string | null
  // A return: goes back at the cost of that movement, up to its quantity.
  returnOfMovementId?: string | null
}

export type StockPostRequest = StockRef & {
  date: string // AAAA-MM-DD
  movementTypeId: string
  // Shown in the kárdex, e.g. the invoice number.
  reference?: string | null
  // Only honoured when the caller has inv.stock.negative.
  allowNegative?: boolean
  lines: StockLine[]
}
export type StockReverseOptions = { date: string; reason: string; allowNegative?: boolean }

export type StockPostResult = {
  documentId: string
  movements: { movementId: string; lineIndex: number; unitCost: string; totalCost: Money }[]
  totalCost: Money
}
// Accounts of a product: its own, else its group's; null when neither has one.
export type ItemAccounts = { inventory: string | null; cogs: string | null }
export type OnHandQuery = { itemId: string; warehouseId?: string; lotNo?: string; at?: string }
