import { Decimal } from 'decimal.js'
import { codeOf } from './source.js'
import { issue, type FaCtx } from './types.js'

// Detail the legacy writes on every line of a depreciation entry, followed by the asset code.
const DETAIL = 'DEPRECIACION DE ACTIVOS '

type LineRow = { detail: string; debit: string; credit: string }

// Compares a run with its imported entry, counting only the lines the module wrote: some
// entries also hold manual lines (a monthly reclassification of the expense).
// `owned` = the entry is exactly the run, so it can belong to this module.
export function checkEntry(ctx: FaCtx, key: string, total: string): { id: string; owned: boolean } | null {
  const entry = ctx.db.prepare('SELECT id FROM gl_journal_entries WHERE empresa_id = ? AND legacy_ref = ? AND is_active = 1')
    .get(ctx.empresaId, key) as { id: string } | undefined
  if (!entry) {
    issue(ctx, 'partida_no_encontrada', key)
    return null
  }
  const lines = ctx.db.prepare('SELECT detail, debit, credit FROM gl_journal_lines WHERE entry_id = ?').all(entry.id) as LineRow[]
  const mine = lines.filter((x) => codeOf(x.detail).startsWith(DETAIL))
  const sum = (side: 'debit' | 'credit') => mine.reduce((s, x) => s.plus(x[side]), new Decimal(0))
  if (!sum('debit').eq(total) || !sum('credit').eq(total)) {
    issue(ctx, 'partida_distinta', key)
    return { id: entry.id, owned: false }
  }
  if (mine.length < lines.length) {
    // Stays 'importado' with its lines as they are: the accountant's part is not this module's.
    issue(ctx, 'partida_con_lineas_manuales', key)
    return { id: entry.id, owned: false }
  }
  return { id: entry.id, owned: true }
}

// Depreciation entries in the ledger with no run in MOVDEPRE: the copy of AFIJO64 is older
// than the ledger's, and going on from here would depreciate those months again.
export function checkNewerLedger(ctx: FaCtx, assetCodes: ReadonlySet<string>): void {
  const rows = ctx.db.prepare(
    `SELECT DISTINCT e.legacy_ref AS ref, e.period AS period, l.detail AS detail
     FROM gl_journal_lines l JOIN gl_journal_entries e ON e.id = l.entry_id
     WHERE e.empresa_id = ? AND e.legacy_ref IS NOT NULL AND e.is_active = 1 AND upper(l.detail) LIKE ?
       AND NOT EXISTS (SELECT 1 FROM fa_depreciation_runs r WHERE r.empresa_id = e.empresa_id AND r.period = e.period)
     ORDER BY e.period`,
  ).all(ctx.empresaId, `${DETAIL}%`) as { ref: string; period: string; detail: string }[]
  for (const r of rows) {
    issue(ctx, 'libro_mas_reciente', r.period)
    const code = codeOf(r.detail).slice(DETAIL.length).split(/\s+/)[0]
    if (code && !assetCodes.has(code)) issue(ctx, 'codigo_solo_en_libro', code)
  }
}
