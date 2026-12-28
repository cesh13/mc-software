import type { SourceTableInfo, WarningBucket } from '../contac/types.js'

export type InventoryImportOptions = {
  // The MCERP root folder (holds INV64/) or the INV64 folder itself.
  sourceRoot: string
  empresaId?: string
  siglas?: string
  // Delete this empresa's previously imported documents first (catalogs are kept and reused).
  replace?: boolean
  userId?: string
  // Fixed clock for tests.
  now?: string
}

// One live MOVIMIEN row, trimmed to what the import needs.
export type LegacyMovement = {
  recno: number
  item: string
  // Null when the row has no date in the legacy file.
  rawDate: string | null
  date: string
  dir: 'in' | 'out'
  concept: string
  number: string
  docClass: string // TIPOFAC: C, F… only in sales and their returns
  supplier: string
  warehouse: string
  destination: string
  transfer: boolean
  quantity: string
  unitCost: string
  total: string
  lot: string | null
  expiresOn: string | null
}

export type StockDifference = {
  item: string
  legacyQty: string
  computedQty: string
  legacyCost: string
  computedCost: string
  // Warehouses whose stock differs, as 'code: legacy / computed'.
  warehouses: string[]
}

// Month balances the legacy system stores (MESES, BODMES, SALDOLO) against the movements.
export type BalanceCheck = {
  table: string
  rowsCompared: number
  quantityMismatches: number
  // Null when the table keeps no value (SALDOLO).
  valueMismatches: number | null
  // Keys whose latest stored month still differs in quantity.
  latestMismatches: number
  samples: string[]
}

export type InventoryParity = {
  itemsCompared: number
  quantityDifferences: StockDifference[]
  costDifferences: StockDifference[]
  balances: BalanceCheck[]
  // Products with no stock whose movements leave a value.
  residues: { item: string; value: string }[]
}

export type InventoryImportReport = {
  empresa: { id: string; siglas: string }
  replaced: { documents: number; movements: number } | null
  source: Record<string, SourceTableInfo>
  counts: Record<string, number>
  // Legacy concept (code and direction) → movement type used, with its movements.
  concepts: { concept: string; direction: 'in' | 'out'; type: string; movements: number }[]
  repeatedConcepts: { concept: string; names: string[]; movements: number }[]
  warnings: Record<string, WarningBucket>
  parity: InventoryParity
}

export const newInventoryReport = (): InventoryImportReport => ({
  empresa: { id: '', siglas: '' }, replaced: null, source: {}, counts: {}, concepts: [], repeatedConcepts: [], warnings: {},
  parity: { itemsCompared: 0, quantityDifferences: [], costDifferences: [], balances: [], residues: [] },
})

type Notes = { warnings: Record<string, WarningBucket> }
export function note(report: Notes, category: string, sample: string): void {
  const bucket = (report.warnings[category] ??= { count: 0, messages: [] })
  bucket.count++
  if (bucket.messages.length < 500) bucket.messages.push(sample)
}

export function add(report: { counts: Record<string, number> }, key: string, n = 1): void {
  report.counts[key] = (report.counts[key] ?? 0) + n
}
