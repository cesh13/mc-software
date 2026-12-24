import type { z } from 'zod'
import {
  isIsoDate, parseImportDate, parseImportMoney, periodOfDate, type EntryType, type GlImportResult, type ImportProblem, type entryImportInput,
} from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { totalsOf } from '../lib/cents.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { Chart } from './accounts.js'
import { listCostCenters } from './cost-centers.js'
import { insertEntry } from './entry-insert.js'
import { validateLines, type LineInput } from './entry-lines.js'
import { listEntryTypes } from './entry-types.js'
import { assignNumber, isNumberTaken } from './numbering.js'
import { assertPeriodOpen } from './periods.js'

type Input = z.output<typeof entryImportInput>
type Group = {
  row: number; type: EntryType; date: string; period: string; number: string; concept: string
  lines: LineInput[]; rows: number[]; broken: boolean
}
// Carries the result out of a transaction that must not be saved.
class Undo extends Error {
  constructor(readonly result: GlImportResult) { super('undo') }
}

const monthMatches = (month: string, period: string) => {
  const digits = month.replace(/\D/g, '')
  return !digits || digits === period.replace('-', '') || (digits.length <= 2 && Number(digits) === Number(period.slice(5)))
}

// Rows of one entry share type, month and number; without a number, type, date and concept.
function groupRows(ctx: Ctx, input: Input, problems: ImportProblem[]): Group[] {
  const types = new Map(listEntryTypes(ctx, false).map((t) => [t.code.toUpperCase(), t]))
  const centers = new Map(listCostCenters(ctx, false).map((c) => [c.code.toUpperCase(), c.id]))
  const accounts = new Map([...Chart.load(ctx).byId.values()].map((a) => [a.code, a.accountId]))
  const groups = new Map<string, Group>()
  for (const r of input.rows) {
    const found: string[] = []
    const type = types.get(r.entryType.trim().toUpperCase())
    if (!type) found.push(r.entryType ? `El tipo de partida ${r.entryType} no existe o está inactivo.` : 'Falta el tipo de partida.')
    const date = parseImportDate(r.date)
    const validDate = date !== null && isIsoDate(date)
    if (!validDate) found.push(`Fecha inválida: ${r.date || '(vacía)'}. Use dd/mm/aaaa.`)
    else if (!monthMatches(r.month, periodOfDate(date))) found.push(`El mes ${r.month} no corresponde a la fecha ${r.date}.`)
    const number = r.number.trim()
    if (number && !(/^\d{1,10}$/.test(number) && Number(number) > 0)) found.push(`Número de partida inválido: ${number}.`)
    const accountId = accounts.get(r.account.trim())
    if (!accountId) found.push(r.account ? `La cuenta ${r.account} no existe.` : 'Falta la cuenta.')
    const center = r.costCenter.trim()
    const costCenterId = center && center !== '0' ? centers.get(center.toUpperCase()) : null
    if (costCenterId === undefined) found.push(`El centro de costo ${center} no existe o está inactivo.`)
    const debit = parseImportMoney(r.debit)
    const credit = parseImportMoney(r.credit)
    if (debit === null) found.push(`Cargo inválido: ${r.debit}.`)
    if (credit === null) found.push(`Abono inválido: ${r.credit}.`)
    if (r.concept.length > 120) found.push('El concepto admite hasta 120 caracteres.')
    if (r.detail.length > 200) found.push('El detalle admite hasta 200 caracteres.')
    for (const message of found) problems.push({ row: r.row, message })
    if (!type || !validDate) continue

    const period = periodOfDate(date)
    const key = number ? `${type.id}|${period}|${Number(number)}` : `${type.id}|${date}||${r.concept.trim().toLowerCase()}`
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { row: r.row, type, date, period, number, concept: r.concept.trim(), lines: [], rows: [], broken: false }))
    if (g.date !== date) {
      problems.push({ row: r.row, message: `La partida ${type.code}-${number} trae dos fechas distintas.` })
      g.broken = true
    }
    if (found.length) g.broken = true
    g.concept ||= r.concept.trim()
    g.rows.push(r.row)
    g.lines.push({ accountId: accountId ?? '', costCenterId: costCenterId ?? null, detail: r.detail.trim(), debit: debit ?? '0.00', credit: credit ?? '0.00', collectDate: null })
  }
  // Given numbers first, so the ones assigned here never take them.
  return [...groups.values()].sort((a, b) => Number(!a.number) - Number(!b.number))
}

// Loads entries from a file. The review runs the very same steps and undoes
// them, so what it accepts is what the import saves. All or nothing.
export function importEntries(ctx: Ctx, input: Input): GlImportResult {
  try {
    return inTx(ctx, (tx) => {
      const problems: ImportProblem[] = []
      const entries: NonNullable<GlImportResult['entries']> = []
      for (const g of groupRows(tx, input, problems)) {
        if (g.broken) continue
        try {
          entries.push(saveGroup(tx, g, input.unbalanced))
        } catch (err) {
          if (!(err instanceof RuleError)) throw err
          // "Línea n" counts inside the entry; the user needs the row of the file.
          const line = /^Línea (\d+): (.*)$/s.exec(err.message)
          problems.push(line ? { row: g.rows[Number(line[1]) - 1] ?? g.row, message: line[2]! } : { row: g.row, message: err.message })
        }
      }
      problems.sort((a, b) => a.row - b.row)
      const failed = problems.length > 0
      const result: GlImportResult = {
        dryRun: input.dryRun, accepted: input.rows.length - new Set(problems.map((p) => p.row)).size,
        problems, created: failed ? 0 : entries.length, entries: failed ? [] : entries,
      }
      if (failed || input.dryRun) throw new Undo(result)
      auditIn(tx, 'importar', 'journal_entry', ctx.empresaId, { entries: entries.length, lines: input.rows.length })
      return result
    })
  } catch (err) {
    if (err instanceof Undo) return err.result
    throw err
  }
}

function saveGroup(tx: Ctx, g: Group, unbalanced: Input['unbalanced']) {
  assertPeriodOpen(tx, g.period)
  const name = `${g.type.code}${g.number ? `-${g.number}` : ''}`
  if (g.number && isNumberTaken(tx, g.period, g.type.id, Number(g.number))) {
    throw new RuleError(`La partida ${name} ya existe en ese mes.`, 409, 'number_taken')
  }
  const lines = validateLines(tx, g.lines, g.concept, false)
  const totals = totalsOf(lines)
  if (!totals.balanced && unbalanced === 'error') {
    throw new RuleError(`La partida ${name} no cuadra: cargos ${totals.debit}, abonos ${totals.credit}.`, 409, 'unbalanced')
  }
  const status = totals.balanced ? 'aplicada' : 'borrador'
  const { number } = assignNumber(tx, g.period, g.type, g.number || undefined)
  const id = insertEntry(tx, {
    period: g.period, entryTypeId: g.type.id, number, date: g.date, concept: g.concept, status, source: 'manual', lines,
  })
  auditIn(tx, 'crear', 'journal_entry', id, { period: g.period, type: g.type.code, number, status, totals, imported: true })
  return {
    entryType: g.type.code, period: g.period, number, date: g.date, concept: g.concept,
    lines: lines.length, debit: totals.debit, draft: status === 'borrador',
  }
}
