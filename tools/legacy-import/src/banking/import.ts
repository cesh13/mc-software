import { existsSync } from 'node:fs'
import path from 'node:path'
import { newId } from '../contac/context.js'
import type { SqlHandle } from '../contac/types.js'
import { resolveEmpresa } from '../common/empresa.js'
import { ImportRefusedError } from '../common/refused.js'
import { childDir, openSource } from '../inventory/source.js'
import { importAccounts, importTypes } from './catalogs.js'
import { entryReader, type BankCtx, type ImportedDocument } from './context.js'
import type { Votes } from './cost-lines.js'
import { importBankDocuments } from './documents.js'
import { checkBankParity, checkPayablesParity } from './parity.js'
import { importDocumentTypes, importSupplierTerms, ledgerCatalogs, supplierIds } from './payables-catalogs.js'
import { importApDocuments, importQuedans } from './payables-documents.js'
import { importPayments, paidByCheck } from './payables-payments.js'
import { importProvisions } from './payables-provisions.js'
import { proposeSettings } from './settings.js'
import { hasTable, importedCounts, wipeImportedBanking } from './state.js'
import { newBankingReport, type BankingImportOptions, type BankingImportReport } from './types.js'

// Bancos and Cuentas por pagar keep their data next to the ledger's, in CONTAC/dbf.
export function bankingDataDir(sourceRoot: string): string {
  if (!existsSync(sourceRoot)) throw new Error(`No existe la carpeta ${sourceRoot}.`)
  const base = childDir(sourceRoot, 'contac') ?? sourceRoot
  return childDir(base, 'dbf') ?? base
}

// Imports the bank movements and the supplier documents in one transaction, on top
// of the ledger already imported: it creates no entries, it only says whose they are.
// Each half runs if its module is installed.
export function importBanking(db: SqlHandle, options: BankingImportOptions): BankingImportReport {
  const bank = hasTable(db, 'bnk_documents')
  const payables = hasTable(db, 'ap_documents')
  if (!bank && !payables) throw new Error('Active los módulos Bancos o Cuentas por pagar y reinicie el servicio antes de importar.')
  const report = newBankingReport()
  const src = openSource(bankingDataDir(path.resolve(options.sourceRoot)), report)
  const now = options.now ?? new Date().toISOString()
  const userId = options.userId ?? 'importador'

  db.transaction(() => {
    const empresa = resolveEmpresa(db, options)
    report.empresa = { id: empresa.id, siglas: empresa.siglas }
    const before = importedCounts(db, empresa.id)
    if (before.bank + before.payables > 0) {
      if (!options.replace) {
        throw new ImportRefusedError(`La empresa ya tiene ${before.bank} movimientos bancarios y ${before.payables} comprobantes importados.`)
      }
      report.replaced = wipeImportedBanking(db, empresa.id)
    }
    const scope = { db, empresaId: empresa.id }
    const ctx: BankCtx = {
      ...scope, report, src, userId, now, ...ledgerCatalogs(scope), suppliers: supplierIds(scope),
      entry: entryReader(db, empresa.id), claimed: new Set(),
    }
    const payments = payables ? [...src.rows('MOVQUE')] : []
    const payableOf = payables ? importSupplierTerms(ctx) : new Map<string, string>()
    let bankDocs = new Map<string, ImportedDocument>()
    if (bank) {
      const accounts = importAccounts(ctx)
      bankDocs = importBankDocuments(ctx, accounts, importTypes(ctx), paidByCheck(payments), payableOf)
      checkBankParity(ctx, accounts.values())
    }
    if (payables) {
      const votes: Votes = new Map()
      const docs = importApDocuments(ctx, importDocumentTypes(ctx), payableOf, votes)
      importQuedans(ctx, docs.values())
      importProvisions(ctx, docs.values(), votes)
      importPayments(ctx, payments, docs, bankDocs)
      proposeSettings(ctx, votes, payableOf)
      checkPayablesParity(ctx, docs.values(), payableOf)
    }
    db.prepare(
      `INSERT INTO core_audit_log (id, empresa_id, user_id, at, module, action, entity, entity_id, detail)
       VALUES (?, ?, ?, ?, 'legacy-import', 'importar', 'banking', ?, ?)`,
    ).run(newId(), empresa.id, userId, now, empresa.id, JSON.stringify({
      counts: report.counts, replaced: report.replaced, settings: report.settings,
      differences: { documents: report.parity.documents.length, suppliers: report.parity.suppliers.length },
    }))
  })()
  return report
}
