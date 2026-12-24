import { newId } from '../contac/context.js'
import { str, type Row } from '../contac/source.js'
import { codeOf, type FaSource } from './source.js'
import { issue, type FaCtx } from './types.js'

export const MISSING_NAME = '(no encontrado en el sistema anterior)'

export type CatalogIds = { ensure(code: string, usedBy: string): string | null }

type Def = {
  table: 'fa_categories' | 'fa_locations' | 'fa_custodians'
  count: 'categories' | 'locations' | 'custodians'
  key: string
  // Column → legacy field, besides code and name.
  extra: Record<string, string>
}

const DEFS = {
  CLASIFI: { table: 'fa_categories', count: 'categories', key: 'codigo', extra: {} },
  CCOSTOA: { table: 'fa_locations', count: 'locations', key: 'ccosto', extra: { notes: 'observa' } },
  EMPLEADO: {
    table: 'fa_custodians', count: 'custodians', key: 'empleado', extra: { address: 'direccion', phone: 'telefono', notes: 'observa' },
  },
} satisfies Record<string, Def>

// Loads one catalog. A code captured in the platform before the import is reused.
export function importCatalog(ctx: FaCtx, src: FaSource, name: keyof typeof DEFS): CatalogIds {
  const def: Def = DEFS[name]
  const ids = new Map<string, string>()
  for (const r of ctx.db.prepare(`SELECT id, code FROM ${def.table} WHERE empresa_id = ?`).all(ctx.empresaId) as { id: string; code: string }[]) {
    ids.set(r.code, r.id)
  }
  const columns = Object.keys(def.extra)
  const insert = ctx.db.prepare(
    `INSERT INTO ${def.table} (id, empresa_id, code, name, ${columns.map((c) => `${c}, `).join('')}is_active, legacy_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ${columns.map(() => '?, ').join('')}1, ?, ?, ?)`,
  )
  const add = (code: string, label: string, row: Row | null) => {
    const id = newId()
    insert.run(id, ctx.empresaId, code, label, ...columns.map((c) => (row && str(row[def.extra[c]!])) || null), code, ctx.now, ctx.now)
    ids.set(code, id)
    ctx.report.counts[def.count]++
    return id
  }
  for (const row of src[name]) {
    const code = codeOf(row[def.key])
    if (code && !ids.has(code)) add(code, str(row['nombre']) || code, row)
  }
  return {
    ensure(code, usedBy) {
      if (!code) return null
      const known = ids.get(code)
      if (known) return known
      issue(ctx, 'catalogo_no_encontrado', `${name} ${code} (activo ${usedBy})`)
      return add(code, MISSING_NAME, null)
    },
  }
}
