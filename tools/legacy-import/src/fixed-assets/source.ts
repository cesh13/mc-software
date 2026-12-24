import { Decimal } from 'decimal.js'
import { findFile } from '../dbf/index.js'
import { openTable, str, type Row } from '../contac/source.js'
import { issue, type FixedAssetsImportReport } from './types.js'

const TABLES = ['ACTIVO', 'MOVDEPRE', 'CLASIFI', 'CCOSTOA', 'EMPLEADO'] as const
const REQUIRED: readonly string[] = ['ACTIVO', 'MOVDEPRE']
export type FaSource = Record<(typeof TABLES)[number], Row[]>

// Live rows of the AFIJO64 tables. Blank rows (the legacy "Agregar" leaves them) are
// marked as deleted in the file, so the reader already drops them.
export function loadFixedAssets(root: string, report: FixedAssetsImportReport): FaSource {
  const dir = findFile(root, 'AFIJO64')
  if (!dir) throw new Error(`No se encontró la carpeta AFIJO64 en ${root}.`)
  const out = {} as FaSource
  for (const name of TABLES) {
    const table = openTable(dir, name)
    if (!table) {
      if (REQUIRED.includes(name)) throw new Error(`No se encontró la tabla ${name}.DBF en ${dir}.`)
      issue({ report }, 'tabla_faltante', name)
      out[name] = []
      continue
    }
    out[name] = [...table.records()].map((r) => r.values)
    report.source[name] = {
      records: table.recordCount, live: out[name].length, deleted: table.recordCount - out[name].length,
      encoding: table.encoding, encodingReason: table.encodingReason,
    }
  }
  return out
}

// N fields come as exact text; an overflowed field ('**') has no value.
export function decimal(v: unknown): Decimal | null {
  const text = str(v)
  return /^-?\d*\.?\d+$/.test(text) ? new Decimal(text) : null
}

export const codeOf = (v: unknown): string => str(v).toUpperCase()
