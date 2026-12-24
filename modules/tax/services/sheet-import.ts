import type { z } from 'zod'
import {
  isIsoDate, isMoney, taxEntryInput, type TaxAmountKey, type TaxAmounts, type TaxImportBook, type TaxImportResult, type taxImportInput,
} from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { partiesOf, type Ctx } from '../lib/context.js'
import { runImport } from './dte-import.js'

const bad = (message: string) => new RuleError(message, 400, 'row_invalid')

function isoDate(raw: string): string {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw)
  const iso = m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : raw
  if (!isIsoDate(iso)) throw bad(`Fecha inválida: ${raw || '(vacía)'}. Use dd/mm/aaaa.`)
  return iso
}

function amount(raw: string): string {
  const v = raw.replace(/[$,\s]/g, '')
  if (!v || v === '-') return '0.00'
  if (!isMoney(v)) throw bad(`Monto inválido: ${raw}.`)
  return v
}

// Position of each value in TAX_IMPORT_COLUMNS.
type Layout = { number: number; numberTo?: number; nrc?: number; name?: number; amounts: Partial<Record<TaxAmountKey, number>>; series: number }
const LAYOUTS: Record<TaxImportBook, Layout> = {
  compras: {
    number: 2, nrc: 3, name: 4, series: 13,
    amounts: {
      internalExempt: 5, internalTaxable: 6, internalVat: 7, importExempt: 8, importTaxable: 9, importVat: 10, vatPerceived: 11, vatWithheld: 12,
    },
  },
  ventas_contribuyente: {
    number: 2, nrc: 3, name: 4, series: 11,
    amounts: { exempt: 5, nonSubject: 6, taxable: 7, vat: 8, vatPerceived: 9, vatWithheld: 10 },
  },
  ventas_consumidor: {
    number: 2, numberTo: 3, series: 8, amounts: { exempt: 4, nonSubject: 5, taxableGross: 6, exportsOutside: 7 },
  },
}

export function importSheet(ctx: Ctx, input: z.output<typeof taxImportInput>): TaxImportResult {
  const at = LAYOUTS[input.book as TaxImportBook]
  return runImport(ctx, input.dryRun, input.rows.map((raw, n) => ({
    name: `Fila ${n + 1}`,
    read: (tx: Ctx) => {
      const cell = (i: number | undefined) => (i === undefined ? '' : raw[i]?.trim() ?? '')
      const amounts: TaxAmounts = {}
      for (const [key, i] of Object.entries(at.amounts)) amounts[key as TaxAmountKey] = amount(cell(i))
      const code = cell(at.series + 2)
      const nrc = cell(at.nrc)
      const party = nrc ? partiesOf(tx)?.byNrc(tx.db, nrc) ?? null : null
      const values = taxEntryInput.parse({
        book: input.book, documentDate: isoDate(cell(0)), period: input.period,
        documentTypeCode: cell(1).padStart(2, '0'), documentClass: code ? '4' : ['12', '13'].includes(cell(1)) ? '3' : '1',
        number: cell(at.number), numberTo: cell(at.numberTo) || null,
        series: cell(at.series), resolution: cell(at.series + 1),
        partyId: party?.id ?? null, partySnapshot: { name: cell(at.name) || party?.name, nrc },
        amounts,
        dte: code ? {
          generationCode: code, controlNo: cell(at.series + 3),
          generationCodeTo: input.book === 'ventas_consumidor' ? cell(at.series + 4) : null,
          controlNoTo: input.book === 'ventas_consumidor' ? cell(at.series + 5) : null,
        } : null,
      })
      return { values, warnings: [] }
    },
  })))
}
