import { Decimal } from 'decimal.js'
import { toMoney } from '@accounting/shared'
import { newId } from '../contac/context.js'
import { str, type Row } from '../contac/source.js'
import type { SqlHandle } from '../contac/types.js'
import { dec, type Reader } from '../inventory/source.js'
import type { BankingImportReport } from './types.js'

export type GlLine = {
  id: string; accountId: string; accountCode: string; costCenterId: string | null; detail: string; debit: Decimal; credit: Decimal
}
export type GlEntry = { id: string; date: string; typeId: string; lines: GlLine[] }
export type ImportedDocument = { id: string; date: string; accountId: string; voided: boolean }

export type BankCtx = {
  db: SqlHandle
  report: BankingImportReport
  src: Reader
  empresaId: string
  userId: string
  now: string
  accounts: Map<string, string> // ledger code → id
  entryTypes: Map<string, string>
  costCenters: Map<string, string>
  suppliers: Map<string, string> // PROVEDOR code → party id
  // Entry by legacy key SALFEC|TIPOPAR|NUMERO.
  entry(key: string): GlEntry | null
  // Entries that a bank document of this import describes.
  claimed: Set<string>
}

export const upper = (v: unknown): string => str(v).toUpperCase()
export const iso = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
export const amount = (r: Row, field: string): string => toMoney(dec(r[field]))
export const entryKey = (salfec: unknown, type: unknown, number: unknown): string => `${str(salfec)}|${str(type)}|${str(number)}`
// '000123' and '123' are the same number, as in modules/banking.
export const numberKey = (n: string): string => n.trim().toUpperCase().replace(/^0+(?=.)/, '')

export function entryReader(db: SqlHandle, empresaId: string): BankCtx['entry'] {
  const find = db.prepare('SELECT id, date, entry_type_id FROM gl_journal_entries WHERE empresa_id = ? AND legacy_ref = ? AND is_active = 1')
  const lines = db.prepare(
    `SELECT l.id, l.account_id, a.code, l.cost_center_id, l.detail, l.debit, l.credit FROM gl_journal_lines l
     JOIN coa_accounts a ON a.id = l.account_id WHERE l.entry_id = ? ORDER BY l.line_no`,
  )
  return (key) => {
    const row = find.get(empresaId, key) as { id: string; date: string; entry_type_id: string } | undefined
    if (!row) return null
    return {
      id: row.id, date: row.date, typeId: row.entry_type_id,
      lines: (lines.all(row.id) as Record<string, string>[]).map((l) => ({
        id: l['id']!, accountId: l['account_id']!, accountCode: l['code']!, costCenterId: l['cost_center_id'] ?? null, detail: l['detail'] ?? '',
        debit: new Decimal(l['debit']!), credit: new Decimal(l['credit']!),
      })),
    }
  }
}

// Inserts a row from an object, so that columns and values cannot drift apart.
export function insert(ctx: BankCtx, table: string, row: Record<string, unknown>): string {
  const id = newId()
  const full: Record<string, unknown> = { id, ...row }
  const keys = Object.keys(full)
  ctx.db.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`)
    .run(...keys.map((k) => (typeof full[k] === 'boolean' ? Number(full[k]) : full[k])))
  return id
}
export const stamps = (ctx: BankCtx) => ({ created_at: ctx.now, updated_at: ctx.now })

// Gives a repeated number '/2', '/3'… and an empty one 'S/N-1'…, and says so through `changed`.
export function uniqueNumbers(changed: (number: string, reason: 'vacio' | 'repetido') => void) {
  const taken = new Set<string>()
  const blanks = new Map<string, number>()
  return (scope: string, raw: string): string => {
    let number = raw
    if (!number) {
      const n = (blanks.get(scope) ?? 0) + 1
      blanks.set(scope, n)
      number = `S/N-${n}`
      changed(number, 'vacio')
    } else {
      for (let n = 2; taken.has(`${scope}|${numberKey(number)}`); n++) number = `${raw}/${n}`
      if (number !== raw) changed(number, 'repetido')
    }
    taken.add(`${scope}|${numberKey(number)}`)
    return number
  }
}
