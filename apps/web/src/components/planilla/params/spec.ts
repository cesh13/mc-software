import type { ParamKind } from '@accounting/shared'
import { formatMoney } from '@/lib/format'

// How each legal parameter is shown and typed. Everything is edited as text and
// converted back at the end; the API validates it against PARAM_SCHEMAS.
export type CellType = 'money' | 'limit' | 'pct' | 'number' | 'bool' | 'text'
export type ParamCell = { key: string; label: string; type: CellType }
export type ParamSpec = { cells: ParamCell[]; tables?: { key: string; label: string; columns: ParamCell[] }[] }

const c = (key: string, label: string, type: CellType): ParamCell => ({ key, label, type })
const brackets = [c('from', 'Desde', 'money'), c('to', 'Hasta', 'limit'), c('fixed', 'Cuota fija', 'money'), c('rate', '% sobre el exceso', 'pct')]
const contribution = [c('employeeRate', 'Empleado (%)', 'pct'), c('employerRate', 'Patrono (%)', 'pct'), c('monthlyCeiling', 'Salario máximo al mes', 'limit')]

export const PARAM_SPECS: Record<ParamKind, ParamSpec> = {
  salario_minimo: { cells: [c('monthly', 'Salario mínimo mensual', 'money')] },
  jornada: { cells: [c('monthDays', 'Días del mes', 'number'), c('dayHours', 'Horas del día', 'number')] },
  isss: { cells: contribution },
  afp: { cells: contribution },
  incaf: { cells: [c('rate', 'Patrono (%)', 'pct'), c('minWorkers', 'Desde cuántos trabajadores', 'number'), c('monthlyCeiling', 'Salario máximo al mes', 'limit')] },
  renta: {
    cells: [
      c('eventualRate', 'Servicios sin contrato (%)', 'pct'), c('foreignRate', 'No domiciliados (%)', 'pct'),
      c('recalcJune', 'Recalcular en junio', 'bool'), c('recalcDecember', 'Recalcular en diciembre', 'bool'),
    ],
    tables: [
      { key: 'monthly', label: 'Tabla mensual', columns: brackets }, { key: 'biweekly', label: 'Tabla quincenal', columns: brackets },
      { key: 'june', label: 'Recálculo de junio', columns: brackets }, { key: 'december', label: 'Recálculo de diciembre', columns: brackets },
    ],
  },
  horas_extras: {
    cells: [],
    tables: [{ key: 'classes', label: 'Clases de hora', columns: [c('code', 'Código', 'text'), c('name', 'Nombre', 'text'), c('multiplier', 'Veces la hora normal', 'pct')] }],
  },
  incapacidad: { cells: [c('employerDays', 'Días que paga el patrono', 'number'), c('rate', 'Porcentaje del salario', 'pct')] },
  vacaciones: { cells: [c('days', 'Días de vacación', 'number'), c('premiumRate', 'Prima (%)', 'pct')] },
  aguinaldo: {
    cells: [c('cutoff', 'Fecha de corte (mes-día)', 'text'), c('exemptAmount', 'Exento de renta hasta', 'money'), c('alimonyRate', 'Cuota alimenticia (%)', 'pct')],
    tables: [{ key: 'tiers', label: 'Días según antigüedad', columns: [c('fromYears', 'Desde años', 'number'), c('days', 'Días de salario', 'number')] }],
  },
  indemnizacion: {
    cells: [
      c('dismissalDays', 'Despido: días por año', 'number'), c('dismissalMinDays', 'Despido: mínimo de días', 'number'),
      c('dismissalCapWages', 'Despido: tope en salarios mínimos', 'number'), c('resignationDays', 'Renuncia: días por año', 'number'),
      c('resignationMinYears', 'Renuncia: años mínimos', 'number'), c('resignationCapWages', 'Renuncia: tope en salarios mínimos', 'number'),
    ],
  },
}

export type Row = Record<string, string | boolean>
export type Draft = { cells: Row; tables: Record<string, Row[]> }
type Obj = Record<string, unknown>

const read = (cols: ParamCell[], v: Obj): Row =>
  Object.fromEntries(cols.map((x) => [x.key, x.type === 'bool' ? v[x.key] === true : v[x.key] == null ? '' : String(v[x.key])]))

export const toDraft = (kind: ParamKind, value: unknown): Draft => {
  const v = value as Obj
  const s = PARAM_SPECS[kind]
  return {
    cells: read(s.cells, v),
    tables: Object.fromEntries((s.tables ?? []).map((t) => [t.key, (v[t.key] as Obj[]).map((r) => read(t.columns, r))])),
  }
}

function write(cols: ParamCell[], row: Row): Obj {
  return Object.fromEntries(cols.map((x) => {
    const v = row[x.key]
    if (typeof v !== 'string') return [x.key, v]
    const text = v.trim().replace(/,/g, '')
    if (x.type === 'limit') return [x.key, text ? cents(text) : null]
    if (x.type === 'number') return [x.key, text === '' ? null : Number(text)]
    return [x.key, x.type === 'money' ? cents(text) : x.type === 'pct' ? text : v.trim()]
  }))
}
// '1000' → '1000.00': amounts are stored with two decimals.
const cents = (v: string) => (/^\d+$/.test(v) ? `${v}.00` : /^\d+\.\d$/.test(v) ? `${v}0` : v)

export const fromDraft = (kind: ParamKind, d: Draft): Obj => {
  const s = PARAM_SPECS[kind]
  return { ...write(s.cells, d.cells), ...Object.fromEntries((s.tables ?? []).map((t) => [t.key, d.tables[t.key]!.map((r) => write(t.columns, r))])) }
}

export function show(type: CellType, v: unknown): string {
  if (type === 'bool') return v ? 'Sí' : 'No'
  if (v == null || v === '') return type === 'limit' ? 'Sin límite' : ''
  return type === 'money' || type === 'limit' ? formatMoney(String(v)) : String(v)
}
