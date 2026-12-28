import { Decimal } from 'decimal.js'
import { reattributeEntries, type Reattribution } from '../common/reattribute.js'
import { add, note } from '../inventory/types.js'
import { entryKey, insert, stamps, uniqueNumbers, type BankCtx, type GlEntry } from './context.js'
import { vote, type Votes } from './cost-lines.js'
import type { ApDocument } from './payables-documents.js'

const salfecOf = (date: string) => date.slice(0, 7).replace('-', '')

// The entry of a document: in its month, or in the month it was received.
function findEntry(ctx: BankCtx, d: ApDocument): { key: string; entry: GlEntry | null } {
  const { salfec, type, number } = d.entry!
  const months = [...new Set([salfec, salfecOf(d.received)].filter(Boolean))]
  for (const m of months) {
    const key = entryKey(m, type, number)
    const entry = type && number ? ctx.entry(key) : null
    if (entry) return { key, entry }
  }
  return { key: entryKey(months[0], type, number), entry: null }
}

// Every document says in which entry it was posted: those entries are the batches
// of "Generar provisión". Cuentas por pagar owns an entry only when it holds these
// documents and nothing else; the others stay in the hands of the ledger.
export function importProvisions(ctx: BankCtx, docs: Iterable<ApDocument>, votes: Votes): void {
  const groups = new Map<string, { entry: GlEntry | null; docs: ApDocument[] }>()
  let pending = 0
  for (const d of docs) {
    if (!d.entry) {
      if (!d.voided) pending++
      continue
    }
    const { key, entry } = findEntry(ctx, d)
    if (!entry) note(ctx.report, 'provision_sin_partida', d.label)
    const group = groups.get(key) ?? { entry, docs: [] }
    group.docs.push(d)
    groups.set(key, group)
  }
  if (pending) ctx.report.counts['sin_provisionar'] = pending
  const numbers = uniqueNumbers(() => undefined)
  const owned: Reattribution[] = []
  const link = ctx.db.prepare('UPDATE ap_documents SET provision_id = ? WHERE id = ?')
  for (const [key, g] of groups) {
    const [salfec, type, number] = key.split('|') as [string, string, string]
    const id = insert(ctx, 'ap_provisions', {
      empresa_id: ctx.empresaId, number: numbers('all', number ? `${type}-${number}-${salfec}` : ''),
      date: g.entry?.date ?? g.docs.map((d) => d.received).sort().at(-1), concept: `Provisión del sistema anterior ${type} ${number}`.trim(),
      gl_entry_id: g.entry?.id ?? null, status: 'open', legacy_key: key, created_by: ctx.userId, ...stamps(ctx),
    })
    add(ctx.report, 'ap_provisions')
    for (const d of g.docs) link.run(id, d.id)
    if (!g.entry) continue
    vote(votes, 'entryTypeId', g.entry.typeId)
    const posted = g.entry.lines.reduce((n, l) => n.plus(l.debit), new Decimal(0))
    const captured = g.docs.reduce((n, d) => n.plus(d.provisionTotal), new Decimal(0))
    if (ctx.claimed.has(g.entry.id)) note(ctx.report, 'provision_en_partida_de_banco', key.replace(/\|/g, ' '))
    else if (!posted.equals(captured)) note(ctx.report, 'provision_distinta', `${key.replace(/\|/g, ' ')}: ${captured.toFixed(2)} / ${posted.toFixed(2)}`)
    else owned.push({ legacyKey: key, toSource: 'cxp', sourceRef: id, confidence: 'exacta' })
  }
  reattributeEntries(ctx.db, ctx.empresaId, owned, { userId: ctx.userId, now: ctx.now })
  findPostedTwice(ctx)
}

// A purchase whose debt appears, with the same text, in another entry too (business-rules.md §10.6).
function findPostedTwice(ctx: BankCtx): void {
  const rows = ctx.db.prepare(
    `SELECT d.legacy_key AS doc, e2.legacy_ref AS other FROM ap_documents d
     JOIN ap_provisions p ON p.id = d.provision_id
     JOIN gl_journal_lines l ON l.entry_id = p.gl_entry_id AND l.account_id = d.payable_account_id AND (l.credit = d.total OR l.debit = d.total)
     JOIN gl_journal_lines l2 ON l2.account_id = l.account_id AND l2.entry_id <> l.entry_id
       AND l2.debit = l.debit AND l2.credit = l.credit AND l2.detail = l.detail
     JOIN gl_journal_entries e2 ON e2.id = l2.entry_id AND e2.is_active = 1
     WHERE d.empresa_id = ? AND d.legacy_key IS NOT NULL AND d.status = 'open' AND l.detail <> ''
       AND l.detail LIKE '%' || d.number || '%'
     GROUP BY d.id, e2.id`,
  ).all(ctx.empresaId) as { doc: string; other: string | null }[]
  for (const r of rows) note(ctx.report, 'documento_en_dos_partidas', `${r.doc} (${r.other ?? ''})`.replace(/\|/g, ' '))
}
