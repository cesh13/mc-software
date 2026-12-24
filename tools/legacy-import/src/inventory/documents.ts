import { Decimal } from 'decimal.js'
import type { InvKind } from '@accounting/shared'
import type { TypeResolver } from './movement-types.js'
import { note, type InventoryImportReport, type LegacyMovement } from './types.js'

// A line has one leg, or two (salida and entrada) in a transfer.
export type DocLine = { legs: { direction: 'in' | 'out'; warehouse: string }[]; m: LegacyMovement }
export type LegacyDocument = {
  key: string
  typeId: string
  kind: InvKind
  number: string
  date: string
  warehouse: string
  destination: string | null
  supplier: string
  lines: DocLine[]
}

const pairKey = (m: LegacyMovement) => [m.concept, m.number, m.date, m.item, m.lot ?? '', m.quantity].join('|')

// Matches each transfer salida with its entrada in the destination warehouse. A
// leg left alone stops being a transfer: it is imported as a plain entrada or salida.
export function pairTransfers(movements: LegacyMovement[], report: InventoryImportReport): void {
  const entradas = new Map<string, LegacyMovement[]>()
  for (const m of movements) {
    if (m.transfer && m.dir === 'in') entradas.set(pairKey(m), [...(entradas.get(pairKey(m)) ?? []), m])
  }
  const alone: LegacyMovement[] = []
  for (const m of movements) {
    if (!m.transfer || m.dir !== 'out') continue
    const list = entradas.get(pairKey(m)) ?? []
    const at = list.findIndex((e) => e.warehouse === m.destination && e.warehouse !== m.warehouse)
    if (at >= 0) list.splice(at, 1)
    else alone.push(m)
  }
  for (const m of [...alone, ...[...entradas.values()].flat()]) {
    m.transfer = false
    note(report, 'transferencia_sin_pareja', `${m.concept} ${m.number}: ${m.item} (${m.dir === 'in' ? 'entrada' : 'salida'})`)
  }
}

// The legacy has no document id: a document is every row with the same concept,
// direction, number, class, date, warehouse and supplier (numbers repeat).
// Transfers must be paired already.
export function groupDocuments(movements: LegacyMovement[], types: TypeResolver): LegacyDocument[] {
  const docs = new Map<string, LegacyDocument>()
  for (const m of movements) {
    const { transfer } = m
    if (transfer && m.dir === 'in') continue // goes with its salida
    const key = [
      transfer ? 'T' : m.dir === 'in' ? 'E' : 'S', m.concept, m.number, m.docClass, m.rawDate ?? '', m.warehouse,
      transfer ? m.destination : m.supplier,
    ].join('|')
    let doc = docs.get(key)
    if (!doc) {
      const type = transfer ? { id: types.transfer().id, kind: 'transferencia' as const } : types.of(m.concept, m.dir)
      doc = {
        key, typeId: type.id, kind: type.kind, number: m.number || 'S/N', date: m.date, warehouse: m.warehouse,
        destination: transfer ? m.destination : null, supplier: m.supplier, lines: [],
      }
      docs.set(key, doc)
    }
    const own = { direction: m.dir, warehouse: m.warehouse }
    doc.lines.push({ m, legs: transfer ? [own, { direction: 'in', warehouse: m.destination }] : [own] })
  }
  return [...docs.values()]
}

export const documentTotal = (doc: LegacyDocument): string =>
  doc.lines.reduce((a, l) => a.plus(l.m.total), new Decimal(0)).toFixed(2)
