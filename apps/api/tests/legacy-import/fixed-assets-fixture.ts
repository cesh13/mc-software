import path from 'node:path'
import { writeDbf, writeFpt, type Cell, type FieldSpec, type Row } from './dbf-writer.js'

const C = (name: string, length: number): FieldSpec => ({ name, type: 'C', length })
const N = (name: string, length: number, decimals = 0): FieldSpec => ({ name, type: 'N', length, decimals })
const D = (name: string): FieldSpec => ({ name, type: 'D', length: 8 })

const ACTIVO = [
  C('codigoa', 10), C('codigoc', 2), C('descrip', 60), C('modelo', 30), C('serie', 30), C('garantia', 30), D('fechacom'), C('proveedor', 10),
  C('ccosto', 2), C('empleado', 10), C('ccostoc', 3), N('activod', 1), N('vcompra', 12, 2), N('vresidual', 2), N('nanos', 5, 2),
  N('vdepre', 12, 2), N('cuotadep', 12, 2), N('vacumula', 12, 2), C('ctaactivo', 14), C('ctadepre', 14), C('ctagasto', 14), C('ctaperaf', 14),
  { name: 'observacio', type: 'M', length: 4 } as FieldSpec,
]
const MOVDEPRE = [
  C('salfec', 6), C('tipopar', 2), C('numero', 7), C('codigoa', 10), N('valordep', 12, 2), C('ctacargo', 14), C('ctaabono', 14), C('ccosto', 3),
  C('concepto', 100), N('ncuota', 3), D('fechad'), C('usuarioe', 10), D('fechae'),
]

const asset = (code: string, over: Partial<Record<string, Cell>>): Row => {
  const base: Record<string, Cell> = {
    codigoa: code, codigoc: 'MA', descrip: `Activo ${code}`, fechacom: '20231215', proveedor: 'P01', ccosto: '01', empleado: 'E1', ccostoc: '001',
    activod: '1', vcompra: '1000.00', vresidual: '**', nanos: '5.00', vdepre: '900.00', cuotadep: '15.00', vacumula: '30.00',
    ctaactivo: '11', ctadepre: '21', ctagasto: '31', ctaperaf: '31', ...over,
  }
  return { values: ACTIVO.map((f) => base[f.name] ?? null) }
}
const line = (salfec: string, numero: string, code: string, amount: string): Row => ({
  values: [salfec, '05', numero, code, amount, '31', '21', '001', `DEPRECIACION ${salfec}`, '0', `${salfec}28`, 'cesar', `${salfec}28`],
})

// Synthetic AFIJO64 plus its entries in CONTAC (names and figures invented):
//   A1 normal, with a note · A2 flagged non-depreciable but depreciated · A3 over-depreciated,
//   unknown account, category, supplier · A4 without purchase date or depreciation · one row deleted.
// Ledger: 2024-01 is exactly the run; 2024-02 also has two manual lines; 2024-03 is not in MOVDEPRE
// and names an asset (A9) that has no record.
export function writeAfijo(root: string): void {
  const at = (...p: string[]) => path.join(root, ...p)
  const [note] = writeFpt(at('AFIJO64', 'dbf', 'ACTIVO.FPT'), ['Comprado usado.\r\nVer garantía.'])
  writeDbf(at('AFIJO64', 'dbf', 'ACTIVO.DBF'), ACTIVO, [
    asset('A1', { observacio: note! }),
    asset('A2', { activod: '2', vacumula: '15.00' }),
    asset('A3', { vcompra: '20.00', vdepre: '10.00', nanos: '1.00', cuotadep: '0.83', vacumula: '12.00', ctagasto: '888', codigoc: 'ZZ', proveedor: 'NADIE' }),
    asset('A4', { fechacom: null, vacumula: '0.00' }),
    { ...asset('A5', {}), deleted: true },
  ])
  writeDbf(at('AFIJO64', 'dbf', 'MOVDEPRE.DBF'), MOVDEPRE, [
    line('202401', '0000001', 'A1', '15.00'), line('202401', '0000001', 'A2', '15.00'), line('202401', '0000001', 'A3', '6.00'),
    line('202402', '0000001', 'A1', '15.00'), line('202402', '0000001', 'A3', '6.00'),
  ])
  writeDbf(at('AFIJO64', 'dbf', 'CLASIFI.DBF'), [C('codigo', 2), C('nombre', 40)], [{ values: ['MA', 'Maquinaria'] }])
  writeDbf(at('AFIJO64', 'dbf', 'CCOSTOa.DBF'), [C('ccosto', 2), C('nombre', 40)], [{ values: ['01', 'Oficina'] }])
  writeDbf(at('AFIJO64', 'dbf', 'EMPLEADO.DBF'), [C('empleado', 10), C('nombre', 40), C('telefono', 15)], [{ values: ['E1', 'Persona Inventada', '2222-0000'] }])
}

// The ledger rows of the runs, to add to the synthetic CONTAC.
const dep = (salfec: string, code: string, amount: string): Cell[][] => [
  [salfec, '05', '0000001', '31', `DEPRECIACION DE ACTIVOS ${code}`, amount, null, null, `${salfec}28`, '', null],
  [salfec, '05', '0000001', '21', `DEPRECIACION DE ACTIVOS ${code}`, null, amount, null, `${salfec}28`, '001', null],
]
export const DEPRECIATION_LEDGER = {
  headers: ['202401', '202402', '202403'].map((s): Cell[] => ['05', '0000001', `DEPRECIACION ${s}`, `${s}28`, s, true, '0']),
  lines: [
    ...dep('202401', 'A1', '15.00'), ...dep('202401', 'A2', '15.00'), ...dep('202401', 'A3', '6.00'),
    ...dep('202402', 'A1', '15.00'), ...dep('202402', 'A3', '6.00'),
    ['202402', '05', '0000001', '31', 'Reclasificacion', '50.00', null, null, '20240228', '', null] as Cell[],
    ['202402', '05', '0000001', '11', 'Reclasificacion', null, '50.00', null, '20240228', '', null] as Cell[],
    ...dep('202403', 'A1', '15.00'), ...dep('202403', 'A9', '3.00'),
  ],
}
