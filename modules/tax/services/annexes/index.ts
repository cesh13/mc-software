import { createHash } from 'node:crypto'
import { desc, and, eq } from 'drizzle-orm'
import { periodLabel, type AnnexInfo, type AnnexResult, type AnnexRun } from '@accounting/shared'
import { RuleError, newId, nowIso } from '@accounting/shared/server'
import { taxExportRuns as x } from '../../schema.js'
import { auditIn, inTx, periodsOf, settingsOf, type Ctx } from '../../lib/context.js'
import { reviewEntry } from '../review.js'
import { toCsv } from './format.js'
import { annex3, annex5 } from './purchases.js'
import { annex1, annex2 } from './sales.js'
import type { Annex } from './types.js'
import { annexVoided } from './voided.js'
import { annex6, annex7, annex8 } from './withholdings.js'
import { annex10, annex11, annex12, annex9 } from './withholdings-made.js'

const ANNEXES: Annex[] = [annex1, annex2, annex3, annex5, annex6, annex7, annex8, annex9, annex10, annex11, annex12, annexVoided]

export const listAnnexes = (): AnnexInfo[] => ANNEXES.map(({ id, label, detail }) => ({ id, label, detail }))

// Contents of one annex with everything that would make Hacienda reject it.
export function buildAnnex(ctx: Ctx, id: string, period: string): AnnexResult {
  const annex = ANNEXES.find((a) => a.id === id)
  if (!annex) throw new RuleError('El anexo no existe.', 404, 'not_found')
  const { rows, entries, issues = [] } = annex.build(ctx, period)
  return {
    id, label: annex.label, detail: annex.detail, period, columns: annex.columns, rows,
    issues: [...issues, ...(id === 'anulados' ? [] : entries.flatMap((r) => reviewEntry(ctx, r)))],
    // At most 25 characters.
    fileName: `F07_${id === 'anulados' ? 'ANULADOS' : `A${id}`}_${period.replace('-', '')}.csv`,
    content: toCsv(rows),
    encoding: settingsOf(ctx).get('tax', 'annexEncoding'),
  }
}

const hash = (content: string) => createHash('sha256').update(content).digest('hex')

// Same contents, leaving a record of the file handed out.
export function generateAnnex(ctx: Ctx, id: string, period: string): AnnexResult {
  const result = buildAnnex(ctx, id, period)
  if (!result.rows.length) throw new RuleError(`No hay datos para este anexo en ${periodLabel(period)}.`, 409, 'annex_empty')
  inTx(ctx, (tx) => {
    const run = {
      id: newId(), empresaId: tx.empresaId, annex: id, period, fileName: result.fileName, sha256: hash(result.content),
      rows: result.rows.length, issues: result.issues.length, generatedBy: tx.userId, generatedAt: nowIso(),
    }
    tx.db.insert(x).values(run).run()
    auditIn(tx, 'generar-anexo', 'anexo_iva', run.id, { annex: id, period, rows: run.rows, issues: run.issues, status: periodsOf(tx).status(period, 'tax') })
  })
  return result
}

// Last file generated of each annex, and whether the books changed since.
export function annexRuns(ctx: Ctx, period: string): AnnexRun[] {
  const rows = ctx.db.select().from(x).where(and(eq(x.empresaId, ctx.empresaId), eq(x.period, period))).orderBy(desc(x.generatedAt)).all()
  const last = rows.filter((r, i) => rows.findIndex((o) => o.annex === r.annex) === i)
  return last.map((r) => ({
    id: r.id, annex: r.annex, period: r.period, fileName: r.fileName, rows: r.rows, issues: r.issues, generatedAt: r.generatedAt,
    changed: hash(buildAnnex(ctx, r.annex, period).content) !== r.sha256,
  }))
}
