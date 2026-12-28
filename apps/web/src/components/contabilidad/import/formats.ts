import { chartRowsOf, entryRowsOf } from '@accounting/shared'

export type ImportKind = 'chart' | 'entries'

// Expected columns in order, with an example; '' = may stay blank.
export const COLUMNS: Record<ImportKind, { name: string; example: string; optional?: boolean }[]> = {
  chart: [
    { name: 'Cuenta', example: '110101' }, { name: 'Nombre', example: 'Caja general' },
    { name: 'Tipo (1 a 7 o nombre)', example: '1' }, { name: 'Cuenta padre', example: '1101', optional: true },
    { name: 'Es detalle (S/N)', example: 'S', optional: true }, { name: 'Nivel', example: '4', optional: true },
    { name: 'Pide centro de costo (S/N)', example: 'N', optional: true },
  ],
  entries: [
    { name: 'Tipo', example: 'PD' }, { name: 'Fecha', example: '05/03/2026' }, { name: 'Número', example: '1', optional: true },
    { name: 'Cuenta', example: '110101' }, { name: 'Detalle', example: 'Venta del día', optional: true },
    { name: 'Cargo', example: '113.00' }, { name: 'Abono', example: '' }, { name: 'Centro de costo', example: '', optional: true },
    { name: 'Concepto', example: 'Ventas del 5 de marzo', optional: true },
  ],
}

const SAMPLES: Record<ImportKind, string[]> = {
  chart: ['1;ACTIVO;1;;N;1;N', '11;ACTIVO CORRIENTE;1;1;N;2;N', '1101;EFECTIVO;1;11;N;3;N', '110101;Caja general;1;1101;S;4;N'],
  entries: [
    'PD;05/03/2026;1;110101;Venta del día;113.00;;;Ventas del 5 de marzo',
    'PD;05/03/2026;1;510101;Venta del día;;100.00;;Ventas del 5 de marzo',
    'PD;05/03/2026;1;210501;IVA débito fiscal;;13.00;;Ventas del 5 de marzo',
  ],
}

// Example file, with BOM so that Excel reads the accents.
export function sampleFile(kind: ImportKind): Blob {
  const heading = COLUMNS[kind].map((c) => c.name).join(';')
  return new Blob(['\uFEFF', [heading, ...SAMPLES[kind]].join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' })
}

export const rowsOf = { chart: chartRowsOf, entries: entryRowsOf }

// Files saved by Excel in Spanish are often Windows-1252 instead of UTF-8.
export async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
