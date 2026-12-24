import { Decimal } from 'decimal.js'
import { addMoney, compareMoney, isPeriod, lastDayOfPeriod, periodFromSalfec, periodLabel, toMoney } from '@accounting/shared'
import { newId } from '../contac/context.js'
import { str, type Row } from '../contac/source.js'
import type { Reattribution } from '../common/reattribute.js'
import { codeMap, type ImportedAsset } from './assets.js'
import { checkEntry } from './ledger.js'
import { codeOf, decimal, type FaSource } from './source.js'
import { issue, type FaCtx } from './types.js'

type Line = { asset: ImportedAsset; row: Row; amount: string }
type Month = { salfec: string; period: string; keys: string[]; lines: Map<string, Line> }

const keyOf = (r: Row) => `${str(r['salfec'])}|${str(r['tipopar'])}|${str(r['numero'])}`

function collect(ctx: FaCtx, src: FaSource, assets: Map<string, ImportedAsset>): Month[] {
  const months = new Map<string, Month>()
  for (const row of src.MOVDEPRE) {
    const salfec = str(row['salfec'])
    const code = codeOf(row['codigoa'])
    const amount = decimal(row['valordep'])
    const period = periodFromSalfec(salfec)
    if (!isPeriod(period) || !amount || amount.lte(0)) continue
    const asset = assets.get(code)
    if (!asset) {
      issue(ctx, 'linea_sin_activo', `${salfec} ${code}`)
      continue
    }
    const m: Month = months.get(salfec) ?? { salfec, period, keys: [], lines: new Map() }
    months.set(salfec, m)
    if (m.lines.has(code)) {
      issue(ctx, 'linea_repetida', `${salfec} ${code}`)
      continue
    }
    if (!m.keys.includes(keyOf(row))) m.keys.push(keyOf(row))
    m.lines.set(code, { asset, row, amount: toMoney(amount) })
  }
  return [...months.values()].sort((a, b) => (a.salfec < b.salfec ? -1 : 1))
}

// MOVDEPRE → runs and lines, one run per month. Accounts are the ones of the line, not
// the asset's current ones. Installments are numbered by month (NCUOTA is always 0).
export function importRuns(ctx: FaCtx, src: FaSource, assets: Map<string, ImportedAsset>): Reattribution[] {
  const accounts = codeMap(ctx, 'coa_accounts')
  const centers = codeMap(ctx, 'gl_cost_centers')
  const insertRun = ctx.db.prepare(
    `INSERT INTO fa_depreciation_runs (id, empresa_id, period, date, concept, status, total, line_count, entry_id, entry_label, legacy_key, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, 'vigente', ?, ?, ?, ?, ?, ?, ?)`,
  )
  const insertLine = ctx.db.prepare(
    `INSERT INTO fa_depreciation_lines (id, run_id, asset_id, amount, installments, installment_no, expense_account_id, accum_account_id, cost_center_id)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
  )
  const accountId = (raw: unknown, where: string) => {
    const code = codeOf(raw)
    const id = accounts.get(code) ?? null
    if (code && !id) issue(ctx, 'cuenta_no_encontrada', `${code} (${where})`)
    return id
  }
  const applied = new Map<string, { n: number; total: Decimal }>()
  const links: Reattribution[] = []

  for (const m of collect(ctx, src, assets)) {
    const id = newId()
    const lines = [...m.lines.values()]
    const total = addMoney(...lines.map((x) => x.amount))
    const key = m.keys[0]!
    const first = lines[0]!.row
    if (m.keys.length > 1) issue(ctx, 'mes_con_varias_partidas', m.period)
    const entry = m.keys.length === 1 ? checkEntry(ctx, key, total) : null
    const date = typeof first['fechad'] === 'string' && first['fechad'].slice(0, 7) === m.period ? first['fechad'] : lastDayOfPeriod(m.period)
    const createdAt = typeof first['fechae'] === 'string' ? `${first['fechae']}T00:00:00.000Z` : ctx.now
    insertRun.run(
      id, ctx.empresaId, m.period, date, str(first['concepto']) || `DEPRECIACION ${periodLabel(m.period)}`, total, lines.length,
      entry?.id ?? null, `${str(first['tipopar'])} ${str(first['numero'])}`.trim() || null, key, str(first['usuarioe']) || ctx.userId, createdAt,
    )
    if (entry?.owned) links.push({ legacyKey: key, toSource: 'activo_fijo', sourceRef: id, confidence: 'exacta' })
    for (const x of lines) {
      const done = applied.get(x.asset.code) ?? { n: 0, total: new Decimal(0) }
      applied.set(x.asset.code, { n: done.n + 1, total: done.total.plus(x.amount) })
      insertLine.run(
        newId(), id, x.asset.id, x.amount, done.n + 1, accountId(x.row['ctacargo'], m.period), accountId(x.row['ctaabono'], m.period),
        centers.get(codeOf(x.row['ccosto'])) ?? null,
      )
    }
    ctx.report.counts.runs++
    ctx.report.counts.lines += lines.length
    ctx.report.counts.depreciated = addMoney(ctx.report.counts.depreciated, total)
  }

  for (const a of assets.values()) {
    const done = toMoney(applied.get(a.code)?.total ?? 0)
    ctx.report.control.storedAccumulated = addMoney(ctx.report.control.storedAccumulated, a.storedAccumulated)
    if (compareMoney(done, a.storedAccumulated) !== 0) issue(ctx, 'acumulado_ficha_distinto', a.code)
    if (!a.depreciable && applied.has(a.code)) issue(ctx, 'no_depreciable_con_lineas', a.code)
    else if (compareMoney(done, a.toDepreciate) > 0) issue(ctx, 'depreciado_de_mas', a.code)
  }
  ctx.report.control.lines = ctx.report.counts.depreciated
  return links
}
