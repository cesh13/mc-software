import path from 'node:path'
import { writeDbf, type Cell, type FieldSpec } from './dbf-writer.js'
import { writeContac } from './fixture.js'
import { writeMcerp } from './parties-fixture.js'

const C = (name: string, length: number): FieldSpec => ({ name, type: 'C', length })
const N = (name: string, length = 12, decimals = 2): FieldSpec => ({ name, type: 'N', length, decimals })
const D = (name: string): FieldSpec => ({ name, type: 'D', length: 8 })
const L = (name: string): FieldSpec => ({ name, type: 'L', length: 1 })

// Entries as [type, number, day of January 2024, [account, debit, credit, detail][]].
type Line = [account: string, debit: string | null, credit: string | null, detail: string]
const ENTRIES: [string, string, string, Line[]][] = [
  ['DI', '000001', '05', [['41', '100.00', null, 'Compra A-1'], ['113', '13.00', null, 'IVA A-1'], ['211', null, '113.00', 'CCF A-1'],
    ['41', '50.00', null, 'Compra A-2'], ['211', null, '50.00', 'CCF A-2']]],
  ['DI', '000002', '06', [['41', '200.00', null, 'Compra B-1'], ['21', null, '200.00', 'CCF B-1'], ['41', '7.00', null, 'Otra cosa'], ['31', null, '7.00', 'Otra cosa']]],
  ['DI', '000003', '20', [['211', '113.00', null, 'CCF A-1'], ['41', null, '113.00', 'Reclasificación']]],
  ['EG', '000001', '10', [['211', '113.00', null, 'Pago A-1'], ['111', null, '113.00', 'Cheque 101']]],
  ['IN', '000001', '11', [['111', '500.00', null, 'Remesa'], ['31', null, '500.00', 'Aporte'], ['111', '30.00', null, 'Otro depósito'], ['31', null, '30.00', 'Aporte']]],
  ['TR', '000001', '12', [['21', '80.00', null, 'Abono B-1'], ['111', null, '80.00', 'Transferencia']]],
  ['EG', '000002', '13', [['41', '10.00', null, 'Uno'], ['41', '15.00', null, 'Dos'], ['111', null, '10.00', 'Cheque 102'], ['111', null, '15.00', 'Cheque 103']]],
  ['IN', '000002', '14', [['111', '40.00', null, 'Remesa'], ['31', null, '40.00', 'Aporte']]],
  ['DI', '000009', '15', [['111', '5.00', null, 'Intereses sin documento'], ['31', null, '5.00', 'Intereses']]],
]

const mov = (type: string, number: string, day: string, amount: string, entry: [string, string], x: { who?: string; concept?: string; supplier?: string; printed?: boolean } = {}): Cell[] =>
  ['001-1', type, number, '202401', `202401${day}`, amount, x.who ?? 'Beneficiario', x.concept ?? 'Pago', entry[0], entry[1], '2', x.printed ?? false, false, x.supplier ?? '']

export const EXTRA_MOVEMENT = mov('1', '999', '28', '1.00', ['EG', '000099'])
// The 500 and the 30 of one entry, in a single movement.
export const SUMMED_MOVEMENT = mov('2', '79', '11', '530.00', ['IN', '000001'])

// A synthetic CONTAC folder with Bancos and Cuentas por pagar (invented data).
// Bank account 001-1 opens with 1,000.00 and its movements are, by the ledger:
//   -113 cheque 101 · +500 remesa (its entry has another bank line of 30 nobody recorded)
//   -80 transfer · -10 and -15, two cheques in one entry · +45 remesa whose entry says 40
//   0 voided cheque 104 without the flag · a repeated cheque number whose entry is missing (-6)
export function writeBanking(root: string, extra: Cell[][] = []): void {
  writeMcerp(root)
  const contac = path.join(root, 'CONTAC')
  writeContac(contac, [])
  const at = (name: string) => path.join(contac, 'dbf', `${name}.DBF`)
  const rows = (list: Cell[][]) => list.map((values) => ({ values }))
  writeDbf(at('CATALOGO'), [C('cuenta', 14), C('nombrecta', 45), N('tipocta', 1, 0), C('anterior', 14), L('es_detalle'), N('nivel', 1, 0), C('union', 14), L('pcosto'), C('codigoa', 3)], rows([
    ['1', 'Activo', '1', '0', false, '1', '', false, ''], ['11', 'Bancos', '1', '1', false, '2', '', false, ''],
    ['111', 'Banco Uno', '1', '11', true, '3', '', false, ''], ['113', 'IVA crédito', '1', '11', true, '3', '', false, ''],
    ['2', 'Pasivo', '2', '0', false, '1', '', false, ''], ['21', 'Proveedores varios', '2', '2', true, '2', '', false, ''],
    ['211', 'Ferretería Uno', '2', '2', true, '2', '', false, ''], ['3', 'Capital', '3', '0', false, '1', '', false, ''],
    ['31', 'Capital social', '3', '3', true, '2', '', false, ''], ['4', 'Gastos', '4', '0', false, '1', '', false, ''],
    ['41', 'Compras', '4', '4', true, '2', '', false, ''],
  ]))
  writeDbf(at('TIPOPAR'), [C('tipopar', 2), C('nombre', 25), L('bancos'), N('numero', 7, 0)], rows([
    ['DI', 'Diario', false, '9'], ['EG', 'Egreso', true, '2'], ['IN', 'Ingreso', true, '2'], ['TR', 'Transferencia', true, '1'],
  ]))
  writeDbf(at('PRESUP'), [C('cuenta', 14), C('periodo', 10), C('ccosto', 3)], [])
  writeDbf(at('PARTIDAS'), [C('tipopar', 2), C('numero', 7), C('concepto', 120), D('fecha'), C('salfec', 6), L('cerrado'), N('generado', 2, 0)],
    rows(ENTRIES.map(([t, n, day]) => [t, n, `Partida ${t} ${n}`, `202401${day}`, '202401', false, '0'])))
  writeDbf(at('DETAPART'), [C('salfec', 6), C('tipopar', 2), C('numero', 7), C('cuenta', 14), C('detalle', 200), N('cargo'), N('abono'), N('tipomov', 1, 0), D('fecha'), C('ccosto', 3), D('fcobro')],
    rows(ENTRIES.flatMap(([t, n, day, lines]) => lines.map((l): Cell[] => ['202401', t, n, l[0], l[3], l[1], l[2], null, `202401${day}`, '', null]))))
  writeDbf(at('PROVEDOR'), [C('provedor', 10), C('nombre', 70), C('registro', 10), C('nit', 17), C('cta', 14), N('plazo', 6, 0)], rows([
    ['P01', 'Ferretería Uno', '123456', '', '211', '30'], ['P02', 'Pinturas Dos', '777-7', '', '21', '0'], ['P03', 'Servicios Tres', '', '', '21', '0'],
  ]))

  writeDbf(at('BANCOS'), [C('codban', 2), C('nombre', 30)], rows([['01', 'Banco Uno']]))
  writeDbf(at('CTABANCO'), [C('ctabanco', 18), C('nombrecta', 30), C('codban', 2), N('tipo', 1, 0), C('cuenta', 14), D('fapertura'), N('saldoi'), D('fechasal'), C('corre', 10), L('cexenta')],
    rows([['001-1', 'Corriente principal', '01', '2', '111', '20200101', '1000.00', '20231231', '0000104', false], ['009', 'Sin cuenta contable', '01', '2', '888', null, '0', null, '', false]]))
  writeDbf(at('TMOV'), [N('tipo', 1, 0), C('nombre', 7), C('nombre_ope', 25), C('tipopar', 2), N('tipo_ope', 1, 0), L('es_cheque'), L('es_remesa'), L('es_nc'), L('es_na')], rows([
    ['1', 'CH', 'Cheque', 'EG', '2', true, false, false, false], ['2', 'RE', 'Remesa', 'IN', '1', false, true, false, false],
    ['5', 'VE', 'Ventas', 'IN', '2', false, true, false, false], ['6', 'TR', 'Transferencia', 'TR', '2', false, false, false, true],
  ]))
  writeDbf(at('MOVIBAN'), [C('ctabanco', 18), N('tipo', 1, 0), C('numdoc', 10), C('salfec', 6), D('fecha'), N('monto'), C('a_nombre', 65), C('concepto', 200), C('tipopar', 2), C('numero', 7), N('tipo_ope', 1, 0), L('impreso'), L('anulado'), C('provedor', 10)], rows([
    mov('1', '0000101', '10', '113.00', ['EG', '000001'], { supplier: 'P01', printed: true }),
    mov('2', '77', '11', '500.00', ['IN', '000001']),
    mov('6', '12', '12', '80.00', ['TR', '000001'], { supplier: 'P02' }), // saved as 'enters', like the legacy does
    mov('1', '0000102', '13', '10.00', ['EG', '000002']),
    mov('1', '0000103', '13', '15.00', ['EG', '000002']),
    mov('2', '78', '14', '45.00', ['IN', '000002']),
    mov('1', '0000104', '15', '0.00', ['EG', '000004'], { who: 'ANULADO' }),
    mov('1', '103', '16', '6.00', ['EG', '000055']),
    ...extra,
  ]))

  writeDbf(at('COMPROB'), [C('codigo', 4), C('nombre', 30), N('operacion', 1, 0), L('lccf')], rows([['CCF', 'Crédito fiscal', '1', true], ['NC', 'Nota de crédito', '2', false]]))
  const doc = [C('provedor', 10), C('tipcomp', 4), C('comprob', 20)]
  const amounts = ['afecta', 'exenta', 'iva', 'ivare', 'ivaper', 'renta', 'otrocar', 'total'].map((n) => N(n))
  const posted = [L('provisiona'), C('tipopar', 2), C('numdoc', 7), C('salfec', 6)]
  writeDbf(at('QUEDAN'), [...doc, C('quedan', 10), D('fecha'), D('recibido'), D('vence'), ...amounts, N('saldo'), ...posted], rows([
    ['P01', 'CCF', 'A-1', '000007', '20240103', '20240105', '20240209', '100.00', '0', '13.00', '0', '0', '0', '0', '113.00', '0.00', true, 'DI', '000001', '202401'],
    ['P01', 'CCF', 'A-2', '000007', '20240104', '20240105', '20240216', '50.00', '0', '0', '0', '0', '0', '0', '50.00', '45.00', true, 'DI', '000001', '202401'],
    ['P02', 'CCF', 'B-1', '', '20240106', '20240106', null, '200.00', '0', '0', '0', '0', '0', '0', '200.00', '90.00', true, 'DI', '000002', '202401'],
    ['P02', 'CCF', 'B-1', '', '20240107', '20240107', null, '9.00', '0', '0', '0', '0', '0', '0', '9.00', '9.00', false, '', '', '202401'], // repeated key
    ['P77', 'CCF', 'X-1', '', '20240107', '20240107', null, '9.00', '0', '0', '0', '0', '0', '0', '9.00', '9.00', false, '', '', '202401'], // no supplier
  ]))
  writeDbf(at('NCREDEB'), [...doc, C('tipcomp2', 4), C('comprob2', 20), D('fecha'), D('recibido'), N('operacion', 1, 0), ...amounts, ...posted], rows([
    ['P01', 'NC', 'N-1', 'CCF', 'A-2', '20240110', '20240110', '2', '5.00', '0', '0', '0', '0', '0', '0', '5.00', false, '', '', '202401'],
    ['P01', 'NC', 'N-2', 'CCF', 'A-9', '20240110', '20240110', '2', '3.00', '0', '0', '0', '0', '0', '0', '3.00', false, '', '', '202401'],
  ]))
  writeDbf(at('PROVISIO'), [C('provedor', 10), C('doc', 4), C('numero', 20), C('cta', 14), C('concepto', 100), N('cargo'), N('abono'), C('ccosto', 3), N('origen', 1, 0)], rows([
    ['P01', 'CCF', 'A-1', '41', 'Compra A-1', '100.00', '0', '', '1'], ['P01', 'CCF', 'A-1', '113', 'IVA A-1', '13.00', '0', '', '1'], ['P01', 'CCF', 'A-1', '211', 'CCF A-1', '0', '113.00', '', '1'],
    ['P01', 'CCF', 'A-2', '41', 'Compra A-2', '50.00', '0', '', '0'], ['P01', 'CCF', 'A-2', '211', 'CCF A-2', '0', '50.00', '', '0'], // ORIGEN 0 is a purchase too
    ['P02', 'CCF', 'B-1', '41', 'Compra B-1', '190.00', '0', '', '1'], ['P02', 'CCF', 'B-1', '21', 'CCF B-1', '0', '200.00', '', '1'], // does not add up
    ['P03', 'CCF', 'Z-1', '41', 'Sin documento', '1.00', '0', '', '1'],
  ]))
  const pay = (supplier: string, number: string, type: string, check: string, amount: string, day: string, manual = false): Cell[] =>
    [supplier, 'CCF', number, '001-1', type, check, '202401', amount, `202401${day}`, manual]
  writeDbf(at('MOVQUE'), [...doc, C('ctabanco', 18), N('tipo', 1, 0), C('numdoc', 10), C('salfec', 6), N('pago'), D('fechach'), L('sistema')], rows([
    pay('P01', 'A-1', '1', '0000101', '100.00', '10'), pay('P01', 'A-1', '1', '0000101', '13.00', '10'),
    pay('P02', 'B-1', '6', '12', '80.00', '12'),
    pay('P02', 'B-1', '1', '0000999', '20.00', '13'), // its cheque does not exist
    pay('P02', 'B-1', '0', 'COMP', '15.00', '14', true),
    pay('P01', 'A-9', '1', '0000102', '1.00', '13'), // its document does not exist
  ]))
}
