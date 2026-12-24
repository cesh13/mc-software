import { newId } from '../contac/context.js'
import type { InvCtx } from './catalogs.js'
import { documentTotal, type LegacyDocument } from './documents.js'
import { add, note } from './types.js'

// Supplier codes as the parties importer left them (INV64's own master first).
function supplierIds(ctx: InvCtx): Map<string, string> {
  const rows = ctx.db.prepare('SELECT id, legacy_refs FROM pty_parties WHERE empresa_id = ? AND legacy_refs IS NOT NULL')
    .all(ctx.empresaId) as { id: string; legacy_refs: string }[]
  const out = new Map<string, string>()
  for (const table of ['CONTAC.PROVEDOR', 'INV64.PROVEDOR']) {
    for (const r of rows) {
      for (const ref of JSON.parse(r.legacy_refs) as { table: string; key: string }[]) {
        if (ref.table === table) out.set(ref.key.toUpperCase(), r.id)
      }
    }
  }
  return out
}

// Rows of a day keep the file's order: the kárdex sorts by date and creation time.
const createdAt = (date: string, recno: number) => new Date(Date.parse(`${date}T00:00:00.000Z`) + (recno % 86_400_000)).toISOString()

// The number is unique per type here but not in the legacy: repeats get '/2', '/3'…
function numberer(ctx: InvCtx) {
  const taken = new Set((ctx.db.prepare('SELECT type_id, number FROM inv_documents WHERE empresa_id = ?')
    .all(ctx.empresaId) as { type_id: string; number: string }[]).map((r) => `${r.type_id}|${r.number}`))
  const last = new Map<string, number>()
  return (typeId: string, number: string): string => {
    const key = `${typeId}|${number}`
    let n = last.get(key) ?? 1
    let candidate = number
    while (taken.has(`${typeId}|${candidate}`)) candidate = `${number}/${++n}`
    last.set(key, n)
    taken.add(`${typeId}|${candidate}`)
    if (candidate !== number) note(ctx.report, 'numero_repetido', candidate)
    return candidate
  }
}

export function writeDocuments(ctx: InvCtx, docs: LegacyDocument[]): void {
  const existing = new Map((ctx.db.prepare(
    `SELECT d.legacy_key AS key, COUNT(m.id) AS n FROM inv_documents d JOIN inv_movements m ON m.document_id = d.id
     WHERE d.empresa_id = ? AND d.legacy_key IS NOT NULL AND m.reversal_of IS NULL GROUP BY d.id`,
  ).all(ctx.empresaId) as { key: string; n: number }[]).map((r) => [r.key, r.n]))
  const suppliers = supplierIds(ctx)
  const numberOf = numberer(ctx)
  const insertDoc = ctx.db.prepare(
    `INSERT INTO inv_documents (id, empresa_id, type_id, number, date, warehouse_id, dest_warehouse_id, party_id, status,
       total_cost, legacy_key, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aplicado', ?, ?, ?, ?, ?)`,
  )
  const insertMov = ctx.db.prepare(
    `INSERT INTO inv_movements (id, empresa_id, document_id, line_no, item_id, warehouse_id, direction, quantity, unit_cost,
       total_cost, lot_no, expires_on, date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  for (const doc of docs) {
    const before = existing.get(doc.key)
    if (before !== undefined) {
      add(ctx.report, 'documentos_ya_importados')
      if (before !== doc.lines.reduce((a, l) => a + l.legs.length, 0)) note(ctx.report, 'documento_cambiado', doc.key)
      continue
    }
    let party: string | null = null
    if (doc.kind === 'compra' && doc.supplier) {
      party = suppliers.get(doc.supplier) ?? null
      if (!party) note(ctx.report, 'proveedor_no_encontrado', `${doc.supplier} (${doc.number})`)
    }
    const id = newId()
    const at = createdAt(doc.date, doc.lines[0]!.m.recno)
    insertDoc.run(
      id, ctx.empresaId, doc.typeId, numberOf(doc.typeId, doc.number), doc.date, ctx.warehouses.get(doc.warehouse)!,
      doc.destination ? ctx.warehouses.get(doc.destination)! : null, party, documentTotal(doc), doc.key, ctx.userId, at, ctx.now,
    )
    add(ctx.report, 'inv_documents')
    doc.lines.forEach(({ m, legs }, n) => {
      for (const leg of legs) {
        insertMov.run(
          newId(), ctx.empresaId, id, n + 1, ctx.items.get(m.item)!, ctx.warehouses.get(leg.warehouse)!, leg.direction,
          m.quantity, m.unitCost, m.total, m.lot, m.expiresOn, doc.date, createdAt(doc.date, m.recno),
        )
        add(ctx.report, 'inv_movements')
      }
    })
  }
}
