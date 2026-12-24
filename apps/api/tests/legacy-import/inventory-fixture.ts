import path from 'node:path'
import { writeDbf, type Cell, type FieldSpec } from './dbf-writer.js'

const C = (name: string, length: number): FieldSpec => ({ name, type: 'C', length })
const N = (name: string, length: number, decimals = 0): FieldSpec => ({ name, type: 'N', length, decimals })
const D = (name: string): FieldSpec => ({ name, type: 'D', length: 8 })
const L = (name: string): FieldSpec => ({ name, type: 'L', length: 1 })

const MOV = [
  C('modelo', 16), D('fecha_mov'), C('tipo_mov', 1), C('concepto', 2), C('nfact_env', 15), C('tipofac', 1), N('cantidad', 13, 5),
  N('bodega', 5), N('costo_pre', 12, 5), N('total', 13, 5), C('proveedor', 10), L('transferir'), N('destino', 2), C('lote', 10), D('fvence'),
]
type Extra = { lot?: string; expires?: string; to?: string; supplier?: string; cls?: string }
const mov = (item: string, date: string | null, dir: string, concept: string, number: string, qty: string, warehouse: string, cost: string, x: Extra = {}): Cell[] => [
  item, date, dir, concept, number, x.cls ?? '', qty, warehouse, cost, (Number(qty) * Number(cost)).toFixed(5), x.supplier ?? '',
  x.to !== undefined, x.to ?? '0', x.lot ?? '', x.expires ?? null,
]

// One more purchase, for a later copy of the same system.
export const LATER_MOVEMENT = mov('A1', '20260310', 'E', 'CO', 'F-9', '1', '1', '2')

// Synthetic INV64 folder (invented data). Stock by the movements:
//   A1  bodega 1: 10 + 10 - 5 - 4 + 1 = 12 · bodega 2: 4 → 16 (ARTICULO agrees)
//   B1  lot L1: 6 - 2 = 4, ARTICULO says 5 and a cost of 9.00 (planted differences)
//   Z9  not in ARTICULO · one row with quantity 0 · one without date (its DATAMOV has it)
export function writeInv64(root: string, extra: Cell[][] = []): void {
  const at = (name: string) => path.join(root, 'INV64', 'DBF', `${name}.DBF`)
  const rows = (list: Cell[][]) => list.map((values) => ({ values }))
  writeDbf(at('BODEGAS'), [N('bodega', 5), C('n_corto', 10), C('descripc', 30), C('direcc', 100)],
    rows([['1', 'CENTRAL', 'Bodega central', 'Calle 1'], ['2', 'SUR', 'Bodega sur', '']]))
  writeDbf(at('TABLA'), [N('grupo', 3), C('nombre_gpo', 25)], rows([['1', 'Herramientas'], ['2', 'Pinturas']]))
  writeDbf(at('CONCEPTO'), [C('concepto', 2), C('nombrecon', 15), C('tipo_mov', 1), L('costo'), C('cta', 14), L('password')], rows([
    ['II', 'INV.INICIAL', 'E', true, '', null], ['EC', 'ENT. POR COMPRA', 'E', true, '', null], ['SV', 'VENTAS', 'S', false, '', null],
    ['CO', 'COMPRAS', 'E', true, '', null], ['SA', 'SALIDA X AJUSTE', 'S', false, '', null], ['EC', 'ENTRA X CAMBIO', 'E', false, '', true],
    ['$M', 'MUESTRA', 'S', false, '', null],
  ]))
  writeDbf(at('ARTICULO'), [
    C('modelo', 16), C('descrip', 80), N('grupo', 3), C('unidad', 12), C('barcode', 20), N('exist_min', 13, 5), N('maxima', 13, 5),
    N('bodega1', 13, 5), N('bodega2', 13, 5), N('costo_prom', 14, 5), C('cta', 14), C('ctacosto', 14), L('esserv'), L('vence'), L('fuera'),
  ], rows([
    ['A1', 'Martillo', '1', 'C/U', '750', '3', '0', '12', '4', '2.33333', '', '', false, false, false],
    ['B1', 'Pintura', '2', '', '', '0', '0', '5', '0', '9', '999', '', false, true, false],
    ['S1', 'Flete', '9', '', '', '0', '0', '0', '0', '0', '', '', true, false, false],
  ]))
  writeDbf(at('DATAMOV'), [D('fecha_mov'), C('tipo_mov', 1), C('concepto', 2), C('nfact_env', 15)], rows([['20260215', 'S', 'SV', '00003']]))
  writeDbf(at('MOVIMIEN'), MOV, rows([
    mov('A1', '20260101', 'E', 'II', '1', '10', '1', '2'),
    mov('B1', '20260101', 'E', 'II', '1', '6', '1', '4', { lot: 'L1', expires: '20271231' }),
    mov('A1', '20260110', 'E', 'CO', 'F-1', '10', '1', '3', { supplier: '0P01' }),
    mov('A1', '20260201', 'S', 'SV', '00001', '5', '1', '2.5', { cls: 'C' }),
    mov('B1', '20260201', 'S', 'SV', '00001', '2', '1', '4', { cls: 'F', lot: 'L1' }), // same number, other class
    mov('A1', '20260205', 'S', 'SA', 'T1', '4', '1', '2.5', { to: '2' }),
    mov('A1', '20260205', 'E', 'SA', 'T1', '4', '2', '2.5', { to: '2' }),
    mov('A1', null, 'S', 'SV', '00003', '1', '1', '2.5', { cls: 'C' }),
    mov('A1', '20260216', 'E', 'SA', 'T2', '2', '1', '2.5', { to: '1' }), // its salida is missing
    mov('A1', '20260217', 'S', '$M', '5', '0', '1', '2.5'),
    mov('Z9', '20260218', 'E', 'XX', '7', '3', '1', '1'),
    ...extra,
  ]))
  writeDbf(at('CIERRE'), [C('fecha', 6), L('cerrado')], rows([['202601', true], ['202602', false]]))
  writeDbf(at('MESES'), [C('modelo', 16), C('salfec', 6), N('fin', 12, 5), N('costof', 12, 5)], rows([
    ['A1', '202601', '20', '50'], ['A1', '202602', '16', '40'], ['B1', '202601', '6', '24'], ['B1', '202602', '5', '20'],
  ]))
  writeDbf(at('BODMES'), [C('modelo', 16), C('salfec', 6), N('bodega', 5), N('final', 12, 5), N('costof', 12, 5)], rows([
    ['A1', '202602', '2', '4', '10'],
  ]))
  writeDbf(at('SALDOLO'), [C('modelo', 16), C('salfec', 6), C('lote', 10), N('bodega', 10), N('fin', 12, 5)], rows([
    ['B1', '202601', 'L1', '1', '6'], ['B1', '202602', 'L1', '1', '4'],
  ]))
}
