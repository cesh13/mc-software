import type { InvDirection, InvKind } from '@accounting/shared'
import { newId } from '../contac/context.js'
import { str } from '../contac/source.js'
import type { InvCtx } from './catalogs.js'
import { freeCode, ruleOf, TRANSFER_TYPE } from './concepts.js'
import { codeOf } from './source.js'
import { add, note, type LegacyMovement } from './types.js'

type TypeRow = { id: string; code: string; direction: InvDirection }
export type TypeResolver = {
  of(concept: string, direction: 'in' | 'out'): { id: string; kind: InvKind }
  transfer(): { id: string }
}

// CONCEPTO → inv_movement_types. Legacy codes repeat (SV, ED, EC, II): its own
// lookup takes the first row, so the first one names the type and the rest are
// reported. A concept used in both directions gets one type for each.
export function importMovementTypes(ctx: InvCtx, movements: LegacyMovement[]): TypeResolver {
  const { db, report } = ctx
  const concepts = new Map<string, { direction: 'in' | 'out'; names: string[]; account: string | null }>()
  for (const r of ctx.src.rows('CONCEPTO')) {
    const code = codeOf(r['concepto'])
    if (!code) continue
    const known = concepts.get(code)
    if (known) {
      known.names.push(str(r['nombrecon']))
      continue
    }
    concepts.set(code, {
      direction: codeOf(r['tipo_mov']) === 'S' ? 'out' : 'in', names: [str(r['nombrecon'])],
      account: ctx.accounts.get(str(r['cta'])) ?? null,
    })
  }

  const byCode = new Map((db.prepare('SELECT id, code, direction FROM inv_movement_types WHERE empresa_id = ?')
    .all(ctx.empresaId) as TypeRow[]).map((t) => [t.code, t]))
  const insert = db.prepare(
    `INSERT INTO inv_movement_types (id, empresa_id, code, name, direction, kind, counter_account_id, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  )
  const ensure = (wanted: string, name: string, direction: InvDirection, kind: InvKind, account: string | null): TypeRow => {
    const same = [wanted, freeCode(wanted, direction, (c) => byCode.get(c) !== undefined && byCode.get(c)!.direction !== direction)]
      .map((c) => byCode.get(c)).find((t) => t?.direction === direction)
    if (same) return same
    const row = { id: newId(), code: freeCode(wanted, direction, (c) => byCode.has(c)), direction }
    insert.run(row.id, ctx.empresaId, row.code, name, direction, kind, account, ctx.now, ctx.now)
    byCode.set(row.code, row)
    add(report, 'inv_movement_types')
    return row
  }

  const uses = new Map<string, number>()
  for (const m of movements) if (!m.transfer) uses.set(`${m.concept}|${m.dir}`, (uses.get(`${m.concept}|${m.dir}`) ?? 0) + 1)
  // Each concept's own direction first, so it keeps the plain code.
  const wanted = new Set([...concepts].map(([code, c]) => `${code}|${c.direction}`))
  for (const key of uses.keys()) wanted.add(key)

  const resolved = new Map<string, { id: string; kind: InvKind }>()
  for (const key of wanted) {
    const [concept, dir] = key.split('|') as [string, 'in' | 'out']
    const c = concepts.get(concept)
    if (!c) note(report, 'concepto_no_encontrado', concept || '(vacío)')
    else if (c.direction !== dir) note(report, 'concepto_en_otra_direccion', `${concept}: ${uses.get(key)} movimientos de ${dir === 'in' ? 'entrada' : 'salida'}`)
    const rule = ruleOf(concept)
    // Purchases and opening stock are entradas by definition.
    const kind = dir === 'out' && (rule.kind === 'inicial' || rule.kind === 'compra') ? 'otro' : rule.kind
    const own = !c || c.direction === dir
    const name = c ? c.names[0] || concept : '(concepto no encontrado en el sistema anterior)'
    const type = ensure(rule.code, own ? name : `${name} (${dir === 'in' ? 'entrada' : 'salida'})`, dir, kind, own ? c?.account ?? null : null)
    resolved.set(key, { id: type.id, kind })
    report.concepts.push({ concept, direction: dir, type: type.code, movements: uses.get(key) ?? 0 })
  }
  for (const [concept, c] of concepts) {
    if (c.names.length > 1) {
      report.repeatedConcepts.push({ concept, names: c.names, movements: (uses.get(`${concept}|in`) ?? 0) + (uses.get(`${concept}|out`) ?? 0) })
    }
  }
  return {
    of: (concept, dir) => resolved.get(`${concept}|${dir}`)!,
    transfer: () => ensure(TRANSFER_TYPE.code, TRANSFER_TYPE.name, 'transfer', 'transferencia', null),
  }
}
