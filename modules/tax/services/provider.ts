import { and, eq } from 'drizzle-orm'
import { taxEntryRequest, type TaxBook } from '@accounting/shared'
import { RuleError, nowIso, type ServiceContext, type TaxBooks, type TaxSourceRef } from '@accounting/shared/server'
import { taxEntries as e } from '../schema.js'
import { auditIn, ctxFrom, type Ctx } from '../lib/context.js'
import { insertEntry, replaceEntry, toValues, voidRow } from './entries-write.js'
import type { EntryValues } from './checks.js'
import type { EntryRow } from './entries-read.js'

const live = (ctx: Ctx, ref: TaxSourceRef, book?: TaxBook): EntryRow[] =>
  ctx.db.select().from(e).where(and(
    eq(e.empresaId, ctx.empresaId), eq(e.status, 'activo'), eq(e.sourceModule, ref.sourceModule), eq(e.sourceRef, ref.sourceRef),
    ...(book ? [eq(e.book, book)] : []),
  )).all()

// What was completed in the tax screens survives when the origin does not send it.
function keepCompleted(row: EntryRow, v: EntryValues, sent: { classification: boolean; withholding: boolean }): EntryValues {
  const out = { ...v }
  if (!sent.classification) {
    Object.assign(out, {
      operationType: row.operationType, costClass: row.costClass, sector: row.sector, costType: row.costType, incomeType: row.incomeType,
    })
  }
  if (!sent.withholding) {
    Object.assign(out, {
      withholdingNumber: row.withholdingNumber, withholdingSeries: row.withholdingSeries,
      withholdingResolution: row.withholdingResolution, withholdingDate: row.withholdingDate,
    })
  }
  out.incomeCode ??= row.incomeCode
  if (row.generationCode === out.generationCode) out.seal ??= row.seal
  return out
}

// Contract `taxBooks` (contratos.md §5).
export function taxBooks(service: ServiceContext): TaxBooks {
  const ctx = ctxFrom(service)
  return {
    register(req) {
      const v = taxEntryRequest.parse(req)
      const values = toValues(ctx, v, v.glEntryId ?? null)
      const row = live(ctx, v, v.book)[0]
      if (!row) return { taxEntryId: insertEntry(ctx, values, v.sourceModule, v.sourceRef) }
      replaceEntry(ctx, row, keepCompleted(row, values, { classification: !!v.classification, withholding: !!v.withholding }))
      return { taxEntryId: row.id }
    },

    void(ref, reason, kind = 'anulado') {
      const row = live(ctx, ref, ref.book)[0]
      if (!row) throw new RuleError('El documento no está en el libro de IVA.', 404, 'not_found')
      voidRow(ctx, row, kind, reason)
    },

    updateDte(ref, dte) {
      for (const row of live(ctx, ref)) {
        const next = {
          generationCode: dte.generationCode.toUpperCase(), controlNo: dte.controlNo.toUpperCase(), seal: dte.seal ?? row.seal,
        }
        if (row.generationCode === next.generationCode && row.controlNo === next.controlNo && row.seal === next.seal) continue
        ctx.db.update(e).set({ ...next, updatedAt: nowIso() }).where(eq(e.id, row.id)).run()
        auditIn(ctx, 'sello', 'renglon_iva', row.id, next)
      }
    },

    find(ref) {
      const row = live(ctx, ref, ref.book)[0]
      return row ? { taxEntryId: row.id, period: row.period } : null
    },
  }
}
