import type { GlEntrySource, GlEntryStatus } from '@accounting/shared'
import { newId, nowIso } from '@accounting/shared/server'
import { glJournalEntries as e, glJournalLines as l } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import type { NormalizedLine } from './entry-lines.js'

// The only place that inserts journal entries: manual capture, copy, CSV
// import, annual close and the ledger contract all end here. Callers validate
// (period, type, lines, balance), assign the number and write the audit trail,
// and must already be inside a transaction.

export type NewEntry = {
  period: string
  entryTypeId: string
  number: string
  date: string
  concept: string
  status: GlEntryStatus
  source: GlEntrySource
  sourceRef?: string | null
  reversesEntryId?: string | null
  lines: NormalizedLine[]
}

export function insertLines(ctx: Ctx, entryId: string, lines: NormalizedLine[]): void {
  // Chunked to stay below SQLite's bound-parameter limit.
  for (let i = 0; i < lines.length; i += 500) {
    const chunk = lines.slice(i, i + 500)
    ctx.db.insert(l).values(chunk.map((line) => ({ id: newId(), entryId, ...line }))).run()
  }
}

export function insertEntry(ctx: Ctx, data: NewEntry): string {
  const { lines, ...header } = data
  const id = newId()
  const now = nowIso()
  ctx.db.insert(e)
    .values({ id, empresaId: ctx.empresaId, ...header, createdBy: ctx.userId, createdAt: now, updatedAt: now })
    .run()
  insertLines(ctx, id, lines)
  return id
}
