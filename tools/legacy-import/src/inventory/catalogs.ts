import { toQty } from '@accounting/shared'
import { newId } from '../contac/context.js'
import { str, type Row } from '../contac/source.js'
import type { SqlHandle } from '../contac/types.js'
import { codeOf, dec, type Reader } from './source.js'
import { add, note, type InventoryImportReport, type LegacyMovement } from './types.js'

export type InvCtx = {
  db: SqlHandle
  report: InventoryImportReport
  src: Reader
  empresaId: string
  userId: string
  now: string
  accounts: Map<string, string> // code → id of detail, active accounts
  warehouses: Map<string, string>
  items: Map<string, string>
}

export function idsByCode(ctx: Pick<InvCtx, 'db' | 'empresaId'>, table: string, extra = ''): Map<string, string> {
  const rows = ctx.db.prepare(`SELECT id, code FROM ${table} WHERE empresa_id = ?${extra}`).all(ctx.empresaId) as { id: string; code: string }[]
  return new Map(rows.map((r) => [r.code.toUpperCase(), r.id]))
}

// Everything here reuses a row that already has the code, so a second run (or a
// catalog captured by hand) is never duplicated nor overwritten.
function importWarehouses(ctx: InvCtx, used: Set<string>): void {
  const insert = ctx.db.prepare(
    `INSERT INTO inv_warehouses (id, empresa_id, code, name, address, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const create = (code: string, name: string, address: string | null, active: boolean) => {
    if (ctx.warehouses.has(code)) return
    const id = newId()
    insert.run(id, ctx.empresaId, code, name, address, active ? 1 : 0, ctx.now, ctx.now)
    ctx.warehouses.set(code, id)
    add(ctx.report, 'inv_warehouses')
  }
  for (const r of ctx.src.rows('BODEGAS')) {
    const code = str(r['bodega'])
    if (code) create(code, str(r['descripc']) || str(r['n_corto']) || `Bodega ${code}`, str(r['direcc']) || null, true)
  }
  for (const code of used) {
    if (ctx.warehouses.has(code)) continue
    note(ctx.report, 'bodega_no_encontrada', code)
    create(code, '(bodega no encontrada en el sistema anterior)', null, false)
  }
}

function importGroups(ctx: InvCtx): Map<string, string> {
  const groups = idsByCode(ctx, 'inv_groups')
  const insert = ctx.db.prepare(
    `INSERT INTO inv_groups (id, empresa_id, code, name, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)`,
  )
  for (const r of ctx.src.rows('TABLA')) {
    const code = str(r['grupo'])
    if (!code || groups.has(code)) continue
    const id = newId()
    insert.run(id, ctx.empresaId, code, str(r['nombre_gpo']) || `Grupo ${code}`, ctx.now, ctx.now)
    groups.set(code, id)
    add(ctx.report, 'inv_groups')
  }
  return groups
}

const positive = (v: unknown): string | null => (dec(v).gt(0) ? toQty(dec(v)) : null)

function importItems(ctx: InvCtx, groups: Map<string, string>, moved: Map<string, number>): void {
  const insert = ctx.db.prepare(
    `INSERT INTO inv_items (id, empresa_id, code, name, group_id, unit, barcode, is_service, tracks_lots, min_qty, max_qty,
       inventory_account_id, cogs_account_id, is_active, legacy_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const account = (r: Row, field: string, item: string): string | null => {
    const code = str(r[field])
    const id = code ? ctx.accounts.get(code) : undefined
    if (code && !id) note(ctx.report, 'cuenta_no_encontrada', `${item}: ${code}`)
    return id ?? null
  }
  for (const r of ctx.src.rows('ARTICULO', true)) {
    const code = codeOf(r['modelo'])
    if (!code) {
      note(ctx.report, 'producto_sin_codigo', `registro ${r.recno}`)
      continue
    }
    if (ctx.items.has(code)) {
      add(ctx.report, 'productos_existentes')
      continue
    }
    const service = r['esserv'] === true
    const group = str(r['grupo'])
    if (!groups.has(group)) note(ctx.report, 'producto_sin_grupo', code)
    if (!/^[A-Z0-9._/-]+$/.test(code)) note(ctx.report, 'codigo_con_simbolos', code)
    const name = str(r['descrip'])
    if (!name) note(ctx.report, 'producto_sin_nombre', code)
    if (service && moved.has(code)) note(ctx.report, 'servicio_con_movimientos', code)
    const inventoryAccount = account(r, 'cta', code)
    if (!service && !inventoryAccount) note(ctx.report, 'producto_sin_cuenta', code)
    const id = newId()
    insert.run(
      id, ctx.empresaId, code, name || '(sin descripción)', groups.get(group) ?? null, codeOf(r['unidad']) || 'UNIDAD',
      str(r['barcode']) || null, service ? 1 : 0, r['vence'] === true ? 1 : 0, positive(r['exist_min']), positive(r['maxima']),
      inventoryAccount, account(r, 'ctacosto', code), r['fuera'] === true ? 0 : 1, code, ctx.now, ctx.now,
    )
    ctx.items.set(code, id)
    add(ctx.report, 'inv_items')
  }
  for (const [code, lines] of moved) {
    if (ctx.items.has(code)) continue
    note(ctx.report, 'producto_no_encontrado', `${code || '(vacío)'}: ${lines} movimientos`)
    const id = newId()
    insert.run(
      id, ctx.empresaId, code || 'SIN-CODIGO', '(producto no encontrado en el sistema anterior)', null, 'UNIDAD',
      null, 0, 0, null, null, null, null, 0, code, ctx.now, ctx.now,
    )
    ctx.items.set(code, id)
    add(ctx.report, 'inv_items')
  }
}

export function importCatalogs(ctx: InvCtx, movements: LegacyMovement[]): void {
  const moved = new Map<string, number>()
  const used = new Set<string>()
  for (const m of movements) {
    moved.set(m.item, (moved.get(m.item) ?? 0) + 1)
    used.add(m.warehouse)
    if (m.transfer) used.add(m.destination)
  }
  importWarehouses(ctx, used)
  importItems(ctx, importGroups(ctx), moved)
}
