// Contracts of the payroll runs, benefits and exported files. Browser-safe.
import { z } from 'zod'
import { payAmount, payDate, payId, payText } from './payroll.js'
import { isPeriod } from './period.js'

export const RUN_TYPES = ['planilla', 'aguinaldo', 'liquidacion'] as const
export type RunType = (typeof RUN_TYPES)[number]
export const RUN_TYPE_LABELS: Record<RunType, string> = {
  planilla: 'Planilla', aguinaldo: 'Aguinaldo', liquidacion: 'Liquidación',
}
export const RUN_STATUSES = ['borrador', 'calculada', 'cerrada', 'anulada'] as const
export type RunStatus = (typeof RUN_STATUSES)[number]
export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  borrador: 'Borrador', calculada: 'Calculada', cerrada: 'Cerrada', anulada: 'Anulada',
}

export const SEVERANCE_REASONS = ['renuncia', 'despido', 'despido_justificado', 'mutuo_acuerdo', 'fin_contrato', 'fallecimiento'] as const
export type SeveranceReason = (typeof SEVERANCE_REASONS)[number]
export const SEVERANCE_LABELS: Record<SeveranceReason, string> = {
  renuncia: 'Renuncia voluntaria', despido: 'Despido sin causa justificada',
  despido_justificado: 'Despido con causa justificada', mutuo_acuerdo: 'Mutuo acuerdo',
  fin_contrato: 'Fin de contrato', fallecimiento: 'Fallecimiento',
}
export const severanceMeta = z.object({
  employeeId: payId,
  reason: z.enum(SEVERANCE_REASONS),
  date: payDate,
  // Start of the vacation year not yet enjoyed. Null = last vacation or hire date.
  vacationFrom: payDate.nullish().transform((v) => v || null),
  pendingDays: z.number().min(0).max(31).default(0),
  includeVacation: z.boolean().default(true),
  includeAguinaldo: z.boolean().default(true),
  chargeLoans: z.boolean().default(true),
})
export type SeveranceMeta = z.output<typeof severanceMeta>

export const payRunInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('planilla'),
    period: z.string().refine(isPeriod, 'Período inválido.'),
    // 1 and 2 = fortnights; 0 = whole month, for employees paid once a month.
    fortnight: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    payDate,
  }),
  z.object({ type: z.literal('aguinaldo'), year: z.number().int().min(2000).max(2100), payDate }),
  z.object({ type: z.literal('liquidacion'), payDate, severance: severanceMeta }),
])
export type PayRunInput = z.input<typeof payRunInput>

// Something typed for one employee in one run ("Modificación de planilla").
export const noveltyInput = z.object({
  employeeId: payId,
  kind: z.enum(['concepto', 'hora_extra', 'horas']),
  conceptId: z.string().nullish().transform((v) => v || null),
  overtimeCode: z.string().nullish().transform((v) => v || null),
  quantity: z.string().trim().regex(/^\d{1,4}(\.\d{1,2})?$/, 'Cantidad inválida.').nullish().transform((v) => v || null),
  amount: payAmount.nullish().transform((v) => v || null),
  note: payText(120),
})
export type NoveltyInput = z.input<typeof noveltyInput>

export const payRunReason = z.object({ reason: z.string().trim().min(10, 'Escriba el motivo (al menos 10 caracteres).').max(200) })

export const payExportInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('planilla_unica'), period: z.string().refine(isPeriod, 'Período inválido.') }),
  z.object({ kind: z.literal('renta_mensual'), period: z.string().refine(isPeriod, 'Período inválido.') }),
  z.object({ kind: z.literal('f910'), year: z.number().int().min(2000).max(2100) }),
  z.object({ kind: z.literal('banco'), runId: payId }),
])
