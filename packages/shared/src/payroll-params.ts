// Legal parameters of the payroll, by effective date. The values below are the
// ones found in public sources on 2026-12-24 (docs/sistema/planilla.md). They are
// loaded as "sin confirmar": the accountant confirms each one on screen.
import { z } from 'zod'
import { isMoney } from './money.js'

const money = z.string().refine((v) => isMoney(v) && !v.startsWith('-'), 'Monto inválido.')
const pct = z.string().regex(/^\d{1,3}(\.\d{1,4})?$/, 'Porcentaje inválido.')

const bracket = z.object({ from: money, to: money.nullable(), fixed: money, rate: pct })
export type TaxBracket = z.infer<typeof bracket>

// Brackets must be contiguous: a gap would silently withhold nothing (PLAN 3.3).
const table = z.array(bracket).min(1).superRefine((rows, ctx) => {
  rows.forEach((r, i) => {
    const next = rows[i + 1]
    const bad = next
      ? r.to === null || Math.round(Number(next.from) * 100) - Math.round(Number(r.to) * 100) !== 1
      : r.to !== null
    if (bad) {
      ctx.addIssue({
        code: 'custom', path: [i],
        message: next ? `El tramo ${i + 2} debe empezar un centavo después del tramo ${i + 1}.` : 'El último tramo no lleva límite superior.',
      })
    }
  })
})

export const PARAM_SCHEMAS = {
  salario_minimo: z.object({ monthly: money }),
  jornada: z.object({ monthDays: z.number().int().positive(), dayHours: z.number().int().positive() }),
  isss: z.object({ employeeRate: pct, employerRate: pct, monthlyCeiling: money.nullable() }),
  afp: z.object({ employeeRate: pct, employerRate: pct, monthlyCeiling: money.nullable() }),
  incaf: z.object({ rate: pct, minWorkers: z.number().int().min(0), monthlyCeiling: money.nullable() }),
  renta: z.object({
    monthly: table, biweekly: table, june: table, december: table,
    recalcJune: z.boolean(), recalcDecember: z.boolean(), eventualRate: pct, foreignRate: pct,
  }),
  horas_extras: z.object({
    classes: z.array(z.object({ code: z.string().min(1).max(10), name: z.string().min(1).max(60), multiplier: pct })).min(1),
  }),
  incapacidad: z.object({ employerDays: z.number().int().min(0), rate: pct }),
  vacaciones: z.object({ days: z.number().int().positive(), premiumRate: pct }),
  aguinaldo: z.object({
    tiers: z.array(z.object({ fromYears: z.number().min(0), days: z.number().positive() })).min(1),
    cutoff: z.string().regex(/^\d{2}-\d{2}$/), exemptAmount: money, alimonyRate: pct,
  }),
  indemnizacion: z.object({
    dismissalDays: z.number().positive(), dismissalMinDays: z.number().min(0), dismissalCapWages: z.number().positive(),
    resignationDays: z.number().positive(), resignationMinYears: z.number().min(0), resignationCapWages: z.number().positive(),
  }),
} as const
export type ParamKind = keyof typeof PARAM_SCHEMAS
export type ParamValues = { [K in ParamKind]: z.infer<(typeof PARAM_SCHEMAS)[K]> }
export const PARAM_KINDS = Object.keys(PARAM_SCHEMAS) as ParamKind[]

export const PARAM_LABELS: Record<ParamKind, string> = {
  salario_minimo: 'Salario mínimo', jornada: 'Días y horas del mes', isss: 'ISSS', afp: 'AFP', incaf: 'INCAF (antes INSAFORP)',
  renta: 'Tablas de renta', horas_extras: 'Horas extras y recargos', incapacidad: 'Incapacidades', vacaciones: 'Vacaciones',
  aguinaldo: 'Aguinaldo', indemnizacion: 'Indemnización y renuncia',
}

export const paramInput = z.object({
  kind: z.enum(PARAM_KINDS as [ParamKind, ...ParamKind[]]),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida.'),
  value: z.unknown(),
  source: z.string().trim().max(300).default(''),
})

export type ParamSet = {
  id: string; kind: ParamKind; effectiveFrom: string; value: unknown; source: string
  isConfirmed: boolean; confirmedBy: string | null; confirmedAt: string | null
}

type Default = { [K in ParamKind]: { kind: K; effectiveFrom: string; value: ParamValues[K]; source: string } }[ParamKind]

const b = (from: string, to: string | null, fixed = '0.00', rate = '0'): TaxBracket => ({ from, to, fixed, rate })
const aguinaldo = (exemptAmount: string) => ({
  tiers: [{ fromYears: 1, days: 15 }, { fromYears: 3, days: 19 }, { fromYears: 10, days: 21 }],
  cutoff: '12-12', exemptAmount, alimonyRate: '30',
})

export const DEFAULT_PARAMS: Default[] = [
  { kind: 'salario_minimo', effectiveFrom: '2025-06-01', value: { monthly: '408.80' }, source: 'Decretos Ejecutivos 11 y 12 de 2025, sector comercio, servicios e industria. Otros sectores tienen otro valor.' },
  { kind: 'jornada', effectiveFrom: '2025-01-01', value: { monthDays: 30, dayHours: 8 }, source: 'Sistema anterior: mes de 30 días y 240 horas.' },
  { kind: 'isss', effectiveFrom: '2025-01-01', value: { employeeRate: '3', employerRate: '7.5', monthlyCeiling: '1000.00' }, source: 'Régimen del ISSS; límite de $1,000 al mes.' },
  { kind: 'afp', effectiveFrom: '2025-01-01', value: { employeeRate: '7.25', employerRate: '8.75', monthlyCeiling: null }, source: 'Ley Integral del Sistema de Pensiones (D.L. 614), artículos 14 y 16. Falta confirmar si hay salario máximo de cotización.' },
  { kind: 'incaf', effectiveFrom: '2025-01-01', value: { rate: '1', minWorkers: 10, monthlyCeiling: '1000.00' }, source: 'Ley del INCAF (D.L. 893): 1 % patronal desde 10 trabajadores. El límite es el del ISSS, como en el sistema anterior.' },
  {
    kind: 'renta', effectiveFrom: '2025-05-01', source: 'Decreto Ejecutivo 10 del 30/04/2025 (reemplaza al 95 de 2015).',
    value: {
      monthly: [b('0.01', '550.00'), b('550.01', '895.24', '17.67', '10'), b('895.25', '2038.10', '60.00', '20'), b('2038.11', null, '288.57', '30')],
      biweekly: [b('0.01', '275.00'), b('275.01', '447.62', '8.83', '10'), b('447.63', '1019.05', '30.00', '20'), b('1019.06', null, '144.28', '30')],
      june: [b('0.01', '3300.00'), b('3300.01', '5371.44', '106.20', '10'), b('5371.45', '12228.60', '360.00', '20'), b('12228.61', null, '1731.42', '30')],
      december: [b('0.01', '6600.00'), b('6600.01', '10742.86', '212.12', '10'), b('10742.87', '24457.14', '720.00', '20'), b('24457.15', null, '3462.86', '30')],
      recalcJune: true, recalcDecember: true, eventualRate: '10', foreignRate: '20',
    },
  },
  {
    kind: 'horas_extras', effectiveFrom: '2025-01-01', source: 'Multiplicadores del sistema anterior; diurna y nocturna coinciden con los artículos 168 y 169 del Código de Trabajo.',
    value: {
      classes: [
        { code: 'HED', name: 'Extra diurna', multiplier: '2' }, { code: 'HEN', name: 'Extra nocturna', multiplier: '2.5' },
        { code: 'H50', name: 'Diurna en descanso semanal (50 %)', multiplier: '1.5' }, { code: 'H75', name: 'Nocturna en descanso semanal (75 %)', multiplier: '1.75' },
        { code: 'HDD', name: 'Extra diurna en descanso semanal', multiplier: '2' }, { code: 'HDN', name: 'Extra nocturna en descanso semanal', multiplier: '2.5' },
        { code: 'NOC', name: 'Recargo por hora nocturna ordinaria', multiplier: '0.25' },
      ],
    },
  },
  { kind: 'incapacidad', effectiveFrom: '2025-01-01', value: { employerDays: 3, rate: '75' }, source: 'Artículo 307 del Código de Trabajo: 75 % los primeros 3 días; desde el cuarto paga el ISSS.' },
  { kind: 'vacaciones', effectiveFrom: '2025-01-01', value: { days: 15, premiumRate: '30' }, source: 'Artículo 177 del Código de Trabajo.' },
  { kind: 'aguinaldo', effectiveFrom: '2025-06-01', value: aguinaldo('817.60'), source: 'Artículos 196 a 202 del Código de Trabajo; exento hasta dos salarios mínimos.' },
  { kind: 'aguinaldo', effectiveFrom: '2026-10-01', value: aguinaldo('1500.00'), source: 'Exento hasta $1,500 si se paga del 01/10 al 20/12 de 2026 (D.L. 673, según la prensa). Confirmar su publicación.' },
  { kind: 'aguinaldo', effectiveFrom: '2026-12-21', value: aguinaldo('817.60'), source: 'Regla permanente: dos salarios mínimos. Revisar si se aprueba otro límite para 2027.' },
  {
    kind: 'indemnizacion', effectiveFrom: '2025-01-01', source: 'Artículo 58 del Código de Trabajo (confirmar si el tope es de 4 salarios mínimos mensuales o diarios) y Ley de prestación por renuncia voluntaria (D.L. 592).',
    value: { dismissalDays: 30, dismissalMinDays: 15, dismissalCapWages: 4, resignationDays: 15, resignationMinYears: 2, resignationCapWages: 2 },
  },
]
