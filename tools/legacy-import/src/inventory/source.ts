import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { toMoney, toQty } from '@accounting/shared'
import { Decimal } from 'decimal.js'
import { findFile, openDbf } from '../dbf/index.js'
import { str, type Row } from '../contac/source.js'
import { note, type InventoryImportReport, type LegacyMovement } from './types.js'

export function childDir(dir: string, name: string): string | null {
  if (!existsSync(dir)) return null
  const hit = readdirSync(dir, { withFileTypes: true }).find((e) => e.isDirectory() && e.name.toLowerCase() === name)
  return hit ? path.join(dir, hit.name) : null
}

// Accepts the MCERP root or the INV64 folder; data lives in its DBF/ sub-folder.
export function inventoryDataDir(sourceRoot: string): string {
  if (!existsSync(sourceRoot)) throw new Error(`No existe la carpeta ${sourceRoot}.`)
  const base = childDir(sourceRoot, 'inv64') ?? sourceRoot
  return childDir(base, 'dbf') ?? base
}

export type Reader = {
  // Live rows of a table, one at a time. A missing optional table yields nothing.
  rows(name: string, required?: boolean): Generator<Row & { recno: number }>
}

type SourceReport = Pick<InventoryImportReport, 'warnings' | 'source'>
export function openSource(dir: string, report: SourceReport): Reader {
  return {
    *rows(name, required = false) {
      const file = findFile(dir, `${name}.dbf`)
      if (!file) {
        if (required) throw new Error(`No se encontró la tabla ${name}.DBF en ${dir}.`)
        note(report, 'tabla_faltante', name)
        return
      }
      const table = openDbf(file)
      let live = 0
      for (const r of table.records()) {
        live++
        yield Object.assign(r.values, { recno: r.recno }) as Row & { recno: number }
      }
      report.source[name] = {
        records: table.recordCount, live, deleted: table.recordCount - live,
        encoding: table.encoding, encodingReason: table.encodingReason,
      }
    },
  }
}

export const codeOf = (v: unknown): string => str(v).toUpperCase()

export function dec(v: unknown): Decimal {
  if ((typeof v !== 'string' && typeof v !== 'number') || v === '') return new Decimal(0)
  try {
    return new Decimal(v)
  } catch {
    return new Decimal(0)
  }
}

const isoOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const headerKey = (r: Row) => [codeOf(r['tipo_mov']), codeOf(r['concepto']), codeOf(r['nfact_env'])].join('|')

// MOVIMIEN → movements in file order. A row without a date takes its header's
// (DATAMOV) or, failing that, the date of the row before it.
export function readMovements(src: Reader, report: InventoryImportReport): LegacyMovement[] {
  const headerDates = new Map<string, string>()
  for (const r of src.rows('DATAMOV')) {
    const date = isoOrNull(r['fecha_mov'])
    if (date && !headerDates.has(headerKey(r))) headerDates.set(headerKey(r), date)
  }
  const out: LegacyMovement[] = []
  let previous: string | null = null
  for (const r of src.rows('MOVIMIEN', true)) {
    const where = `${codeOf(r['concepto'])} ${str(r['nfact_env'])} (registro ${r.recno})`
    const quantity = dec(r['cantidad'])
    if (!quantity.gt(0)) {
      note(report, quantity.isZero() ? 'cantidad_cero' : 'cantidad_negativa', where)
      continue
    }
    const dir = codeOf(r['tipo_mov'])
    if (dir !== 'E' && dir !== 'S') {
      note(report, 'sin_direccion', where)
      continue
    }
    const rawDate = isoOrNull(r['fecha_mov'])
    const date: string | null = rawDate ?? headerDates.get(headerKey(r)) ?? previous
    if (!date) {
      note(report, 'sin_fecha_omitido', where)
      continue
    }
    if (!rawDate) note(report, 'sin_fecha', where)
    previous = date
    const cost = dec(r['costo_pre'])
    const stored = dec(r['total'])
    const total = stored.isZero() ? quantity.mul(cost) : stored
    out.push({
      recno: r.recno, item: codeOf(r['modelo']), rawDate, date, dir: dir === 'E' ? 'in' : 'out', concept: codeOf(r['concepto']),
      number: codeOf(r['nfact_env']), docClass: codeOf(r['tipofac']), supplier: codeOf(r['proveedor']),
      warehouse: str(r['bodega']) || '0', destination: str(r['destino']) || '0', transfer: r['transferir'] === true,
      quantity: toQty(quantity), unitCost: toQty(cost.isZero() ? total.div(quantity) : cost), total: toMoney(total),
      lot: codeOf(r['lote']) || null, expiresOn: isoOrNull(r['fvence']),
    })
  }
  return out
}
