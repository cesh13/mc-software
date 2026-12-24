import { eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  taxEntryInput, taxTotal, type TaxEntryValues, type TaxImportResult, type TaxImportRow, type dteImportInput,
} from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { coreEmpresaProfileRef as profile } from '../refs.js'
import { inTx, partiesOf, settingsOf, type Ctx } from '../lib/context.js'
import { parseDte, type Company } from './dte-parse.js'
import { lastClassification } from './entries-read.js'
import { insertEntry, toValues } from './entries-write.js'

const companyOf = (ctx: Ctx): Company =>
  ctx.db.select({ nit: profile.nit, nrc: profile.nrc }).from(profile).where(eq(profile.empresaId, ctx.empresaId)).get() ?? { nit: '', nrc: '' }

// One file → the values of its entry, linked to the party with that NRC and
// classified like the last purchase from it.
export function readDte(ctx: Ctx, document: unknown, period: string, company = companyOf(ctx)): { values: TaxEntryValues; warnings: string[] } {
  const { entry, warnings } = parseDte(document, company, (date) => settingsOf(ctx).get<string>('tax', 'vatRate', date))
  const nrc = entry.partySnapshot.nrc
  const party = nrc ? partiesOf(ctx)?.byNrc(ctx.db, nrc) ?? null : null
  const isPurchase = entry.book === 'compras'
  const values = taxEntryInput.parse({
    ...entry, partyId: party?.id ?? null, period: isPurchase ? period : undefined,
    classification: isPurchase && party ? lastClassification(ctx, party.id) : null,
  })
  return { values, warnings }
}

// Shared by the file and the spreadsheet loads: runs each row, keeping the good
// ones. A repeated document is skipped, so a folder can be loaded again.
export function runImport(
  ctx: Ctx, dryRun: boolean, items: { name: string; read: (tx: Ctx) => { values: TaxEntryValues; warnings: string[] } }[],
): TaxImportResult {
  const rows: TaxImportRow[] = []
  const ROLLBACK = new Error('dry run')
  const run = (tx: Ctx) => items.forEach((item, n) => {
    const row: TaxImportRow = {
      row: n + 1, name: item.name, status: 'ok', message: '', warnings: [], book: null, date: null, number: null, party: null, total: null,
    }
    rows.push(row)
    try {
      const { values, warnings } = item.read(tx)
      Object.assign(row, {
        warnings, book: values.book, date: values.documentDate, number: values.number, party: values.partySnapshot.name,
        total: taxTotal(values.book, values.amounts),
      })
      insertEntry(tx, toValues(tx, values), 'archivo')
    } catch (err) {
      if (err instanceof RuleError) {
        row.status = err.code === 'duplicate' ? 'repetido' : 'error'
        row.message = err.message
      } else if ((err as Error).name === 'ZodError') {
        row.status = 'error'
        row.message = (err as { issues?: { message: string }[] }).issues?.map((i) => i.message).join(' ') ?? 'Datos inválidos.'
      } else throw err
    }
  })
  try {
    inTx(ctx, (tx) => {
      run(tx)
      // A dry run inserts too, to find repeated documents inside the load itself.
      if (dryRun) throw ROLLBACK
    })
  } catch (err) {
    if (err !== ROLLBACK) throw err
  }
  const count = (s: TaxImportRow['status']) => rows.filter((r) => r.status === s).length
  return { dryRun, accepted: count('ok'), skipped: count('repetido'), failed: count('error'), rows }
}

export function importDtes(ctx: Ctx, input: z.output<typeof dteImportInput>): TaxImportResult {
  const company = companyOf(ctx)
  return runImport(ctx, input.dryRun, input.files.map((f) => ({
    name: f.name, read: (tx: Ctx) => readDte(tx, f.document, input.period, company),
  })))
}
