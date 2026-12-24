import type { SourceTableInfo, WarningBucket } from '../contac/types.js'

export type BankingImportOptions = {
  // The MCERP root folder (holds CONTAC/, where Bancos and CxP keep their data) or the CONTAC folder itself.
  sourceRoot: string
  empresaId?: string
  siglas?: string
  // Delete this empresa's previously imported movements first (catalogs are kept and reused).
  replace?: boolean
  userId?: string
  now?: string
}

// Balance of a bank account by its documents against its ledger account.
export type AccountParity = {
  account: string; glAccount: string; documents: string; ledger: string; difference: string
  // What explains it: the opening balance against the ledger's of that day, ledger lines no movement describes, and movements whose amount is not the entry's.
  openingDifference: string; unlinkedLines: number; unlinkedNet: string; amountDifferences: string
  // Several bank accounts share the ledger account, so it cannot be compared alone.
  shared: boolean
}
export type DocumentParity = { document: string; legacy: string; computed: string }
export type SupplierParity = { supplier: string; glAccount: string; documents: string; ledger: string }

export type BankingImportReport = {
  empresa: { id: string; siglas: string }
  replaced: { bank: number; payables: number } | null
  source: Record<string, SourceTableInfo>
  counts: Record<string, number>
  warnings: Record<string, WarningBucket>
  // Settings of Cuentas por pagar deduced from the legacy provisions, 'label: account'.
  settings: string[]
  parity: { accounts: AccountParity[]; documentsCompared: number; documents: DocumentParity[]; suppliers: SupplierParity[] }
}

export const newBankingReport = (): BankingImportReport => ({
  empresa: { id: '', siglas: '' }, replaced: null, source: {}, counts: {}, warnings: {}, settings: [],
  parity: { accounts: [], documentsCompared: 0, documents: [], suppliers: [] },
})
