import type { ConceptKind } from '@accounting/shared'
import type { SystemKey } from './calc/types.js'

type Def = { code: string; name: string; kind: ConceptKind; key?: SystemKey; isss?: boolean; pension?: boolean; tax?: boolean }
const all = { isss: true, pension: true, tax: true }

// Concepts every empresa starts with, in payslip order. The ones with `key` are
// written by the calculation; the rest are the usual manual ones.
export const STARTING_CONCEPTS: Def[] = [
  { code: 'SUELDO', name: 'Sueldo', kind: 'ingreso', key: 'SUELDO', ...all },
  { code: 'HEXTRA', name: 'Horas extras', kind: 'ingreso', key: 'HEXTRA', ...all },
  { code: 'VACACION', name: 'Vacación', kind: 'ingreso', key: 'VACACION', ...all },
  { code: 'PRIMAVAC', name: 'Prima de vacación', kind: 'ingreso', key: 'PRIMAVAC', ...all },
  { code: 'INCAP', name: 'Incapacidad a cargo del patrono', kind: 'ingreso', key: 'INCAP', ...all },
  { code: 'COMISION', name: 'Comisiones', kind: 'ingreso', ...all },
  { code: 'BONO', name: 'Bonificación', kind: 'ingreso', tax: true },
  { code: 'REINTEGRO', name: 'Reintegros y viáticos', kind: 'ingreso' },
  { code: 'AGUINALDO', name: 'Aguinaldo', kind: 'ingreso', key: 'AGUINALDO', tax: true },
  { code: 'INDEM', name: 'Indemnización o prestación por renuncia', kind: 'ingreso', key: 'INDEM' },
  { code: 'VACPROP', name: 'Vacación proporcional', kind: 'ingreso', key: 'VACPROP', ...all },
  { code: 'AGUIPROP', name: 'Aguinaldo proporcional', kind: 'ingreso', key: 'AGUIPROP', tax: true },
  { code: 'TARDANZA', name: 'Llegadas tarde', kind: 'descuento', key: 'TARDANZA', ...all },
  { code: 'ISSS', name: 'ISSS', kind: 'descuento', key: 'ISSS' },
  { code: 'AFP', name: 'AFP', kind: 'descuento', key: 'AFP' },
  { code: 'RENTA', name: 'Renta', kind: 'descuento', key: 'RENTA' },
  { code: 'PROCU', name: 'Retención de Procuraduría', kind: 'descuento', key: 'PROCU' },
  { code: 'PRESTAMO', name: 'Préstamos', kind: 'descuento' },
  { code: 'ANTICIPO', name: 'Anticipos', kind: 'descuento' },
  { code: 'COOP', name: 'Cooperativa', kind: 'descuento' },
  { code: 'OTRODESC', name: 'Otros descuentos', kind: 'descuento' },
  { code: 'ISSSP', name: 'ISSS patronal', kind: 'patronal', key: 'ISSSP' },
  { code: 'AFPP', name: 'AFP patronal', kind: 'patronal', key: 'AFPP' },
  { code: 'INCAF', name: 'INCAF', kind: 'patronal', key: 'INCAF' },
]
