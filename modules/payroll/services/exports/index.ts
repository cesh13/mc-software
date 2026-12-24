import { createHash } from 'node:crypto'
import type { z } from 'zod'
import type { PayExportFile, payExportInput } from '@accounting/shared'
import { newId, nowIso, RuleError } from '@accounting/shared/server'
import { payExportFiles } from '../../schema.js'
import { auditIn, inTx, type Ctx } from '../../lib/context.js'
import { employeeRow } from '../employees.js'
import { total } from '../history.js'
import { runRow } from '../run-store.js'
import { runLines } from '../runs-read.js'
import { cleanName, digitsOnly, toCsv, type FileDraft } from './csv.js'
import { planillaUnica } from './planilla-unica.js'
import { f910, rentaMensual } from './renta.js'

// Generic deposit file: account, name, net, concept, e-mail (legacy "Subir al Banco").
function bankDeposit(ctx: Ctx, runId: string): FileDraft {
  const run = runRow(ctx, runId)
  if (run.status !== 'cerrada') throw new RuleError('Cierre la planilla antes de generar el archivo del banco.', 409, 'run_not_closed')
  const warnings: string[] = []
  const rows = runLines(ctx, runId).filter((x) => x.net !== '0.00').flatMap((x) => {
    const e = employeeRow(ctx, x.employeeId)
    if (!e.bankAccount) {
      warnings.push(`${e.code}: sin cuenta bancaria; no va en el archivo.`)
      return []
    }
    const concept = run.type === 'liquidacion' ? 'LIQUIDACION' : cleanName(run.label.replace('ª', 'A'))
    return [[digitsOnly(e.bankAccount), cleanName(x.employeeName), x.net!, concept, e.email ?? '']]
  })
  return {
    fileName: `BANCO_${run.period.replace('-', '')}_${run.fortnight ?? run.type.slice(0, 3)}.csv`, layout: 'generico-1', rows,
    separator: ';', total: total(rows.map((r) => r[2]!)), warnings,
  }
}

function draftOf(ctx: Ctx, input: z.output<typeof payExportInput>): FileDraft {
  if (input.kind === 'banco') return bankDeposit(ctx, input.runId)
  if (input.kind === 'f910') return f910(ctx, input.year)
  return input.kind === 'planilla_unica' ? planillaUnica(ctx, input.period) : rentaMensual(ctx, input.period)
}

function periodOf(ctx: Ctx, input: z.output<typeof payExportInput>): string {
  if (input.kind === 'banco') return runRow(ctx, input.runId).period
  return input.kind === 'f910' ? String(input.year) : input.period
}

// Builds the file from closed runs and leaves a record of it (not of its content).
export function generateExport(ctx: Ctx, input: z.output<typeof payExportInput>): PayExportFile {
  const draft = draftOf(ctx, input)
  const dataRows = draft.rows.length - (input.kind === 'renta_mensual' ? 1 : 0)
  if (dataRows === 0) throw new RuleError('No hay datos de planillas cerradas para ese archivo.', 409, 'export_empty')
  const content = toCsv(draft.rows, draft.separator)
  const period = periodOf(ctx, input)
  const id = newId()
  inTx(ctx, (tx) => {
    tx.db.insert(payExportFiles).values({
      id, empresaId: tx.empresaId, kind: input.kind, period, layoutVersion: draft.layout, rowCount: dataRows,
      sha256: createHash('sha256').update(content).digest('hex'), generatedBy: tx.userId, generatedAt: nowIso(),
    }).run()
    auditIn(tx, 'exportar', 'archivo_planilla', id, { kind: input.kind, period, rows: dataRows })
  })
  return { fileName: draft.fileName, content, rows: dataRows, total: draft.total, warnings: draft.warnings }
}
