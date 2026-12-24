// Contracts of the payroll module (Zod schemas + labels). Browser-safe.
import { z } from 'zod'
import { isIsoDate, isPeriod } from './period.js'

export const payDate = z.string().refine(isIsoDate, 'Fecha inválida.')
export const payAmount = z.string().trim().regex(/^\d{1,9}(\.\d{1,2})?$/, 'Monto inválido.')
const id = z.string().trim().min(1)
const optText = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null)
const code = (max: number) => z.string().trim().toUpperCase().min(1, 'Escriba el código.').max(max)
const digits = (len: number, label: string) =>
  z.string().trim().nullish().transform((v) => v?.replace(/[\s-]/g, '') || null)
    .refine((v) => v === null || new RegExp(`^\\d{${len}}$`).test(v), `${label} lleva ${len} dígitos.`)

export const PAY_TYPES = ['mensual', 'hora'] as const
export type PayType = (typeof PAY_TYPES)[number]
export const PAY_TYPE_LABELS: Record<PayType, string> = { mensual: 'Salario mensual', hora: 'Por hora' }

export const PAY_FREQUENCIES = ['quincenal', 'mensual'] as const
export type PayFrequency = (typeof PAY_FREQUENCIES)[number]
export const PAY_FREQUENCY_LABELS: Record<PayFrequency, string> = { quincenal: 'Quincenal', mensual: 'Mensual (un solo pago)' }

// Institution codes are the ones of the Planilla Única file. The legacy IVM, INPEP
// and IPSFA regimes are not calculated (PLAN 3.8).
export const PENSION_SCHEMES = ['COF', 'MAX', 'NINGUNA'] as const
export type PensionScheme = (typeof PENSION_SCHEMES)[number]
export const PENSION_LABELS: Record<PensionScheme, string> = { COF: 'AFP Confía', MAX: 'AFP Crecer', NINGUNA: 'Ninguna' }

export const DOC_TYPES = ['01', '02', '03', '04'] as const
export const DOC_TYPE_LABELS: Record<(typeof DOC_TYPES)[number], string> = {
  '01': 'DUI', '02': 'Pasaporte', '03': 'Carné de minoridad', '04': 'Carné de residente',
}

export const departmentInput = z.object({
  code: code(10),
  name: z.string().trim().min(1).max(60),
  costCenterId: z.string().nullish().transform((v) => v || null),
})
export const positionInput = z.object({ code: code(10), name: z.string().trim().min(1).max(60) })

export const employeeInput = z.object({
  code: code(15),
  firstName: z.string().trim().min(1, 'Escriba el primer nombre.').max(40),
  secondName: optText(40),
  firstSurname: z.string().trim().min(1, 'Escriba el primer apellido.').max(40),
  secondSurname: optText(40),
  marriedSurname: optText(40),
  docType: z.enum(DOC_TYPES).default('01'),
  docNumber: optText(20),
  nit: digits(14, 'El NIT'),
  isssNumber: digits(9, 'El número de ISSS'),
  nup: digits(12, 'El NUP'),
  birthDate: payDate.nullish().transform((v) => v || null),
  sex: z.enum(['F', 'M']).nullish().transform((v) => v || null),
  phone: optText(30),
  email: optText(120),
  address: optText(250),
  hireDate: payDate,
  departmentId: z.string().nullish().transform((v) => v || null),
  positionId: z.string().nullish().transform((v) => v || null),
  payType: z.enum(PAY_TYPES).default('mensual'),
  frequency: z.enum(PAY_FREQUENCIES).default('quincenal'),
  pension: z.enum(PENSION_SCHEMES).default('COF'),
  // Services without employment relation: flat income tax, no ISSS or AFP (legacy EVENTUAL).
  isEventual: z.boolean().default(false),
  isForeign: z.boolean().default(false),
  skipIsss: z.boolean().default(false),
  skipRecalc: z.boolean().default(false),
  noAguinaldo: z.boolean().default(false),
  hasAlimony: z.boolean().default(false),
  bankName: optText(60),
  bankAccount: optText(30),
})
export type EmployeeInput = z.input<typeof employeeInput>

export const salaryInput = z.object({
  effectiveFrom: payDate,
  amount: payAmount.refine((v) => !/^0+(\.0+)?$/.test(v), 'El salario no puede quedar en cero.'),
  reason: z.string().trim().min(1, 'Escriba el motivo.').max(120),
})
export const priorIncomeInput = z.object({
  year: z.number().int().min(2000).max(2100),
  taxable: payAmount,
  withheld: payAmount,
  note: optText(120),
})

export const CONCEPT_KINDS = ['ingreso', 'descuento', 'patronal'] as const
export type ConceptKind = (typeof CONCEPT_KINDS)[number]
export const CONCEPT_KIND_LABELS: Record<ConceptKind, string> = {
  ingreso: 'Ingreso', descuento: 'Descuento', patronal: 'Aporte patronal',
}
export const conceptInput = z.object({
  code: code(10),
  name: z.string().trim().min(1).max(60),
  kind: z.enum(['ingreso', 'descuento']),
  // On an ingreso: it adds to the base. On a descuento: it lowers the base.
  affectsIsss: z.boolean().default(false),
  affectsPension: z.boolean().default(false),
  affectsTax: z.boolean().default(false),
})
export const conceptAccountInput = z.object({
  conceptId: id,
  costCenterId: z.string().nullish().transform((v) => v || null),
  debitAccountId: z.string().nullish().transform((v) => v || null),
  creditAccountId: z.string().nullish().transform((v) => v || null),
})

export const RECURRING_SCHEDULES = ['cada', 'q1', 'q2', 'unica'] as const
export type RecurringSchedule = (typeof RECURRING_SCHEDULES)[number]
export const RECURRING_LABELS: Record<RecurringSchedule, string> = {
  cada: 'En cada planilla', q1: 'Solo 1.ª quincena', q2: 'Solo 2.ª quincena', unica: 'Una sola vez',
}
export const recurringInput = z.object({
  employeeId: id,
  conceptId: id,
  amount: payAmount,
  schedule: z.enum(RECURRING_SCHEDULES).default('cada'),
  startDate: payDate,
  endDate: payDate.nullish().transform((v) => v || null),
  // Total to charge (loan or fixed number of instalments). Null = until deactivated.
  total: payAmount.nullish().transform((v) => v || null),
  reference: optText(40),
})

export const ABSENCE_KINDS = ['incapacidad', 'permiso_con_pago', 'permiso_sin_pago', 'ausencia', 'suspension', 'tardanza'] as const
export type AbsenceKind = (typeof ABSENCE_KINDS)[number]
export const ABSENCE_LABELS: Record<AbsenceKind, string> = {
  incapacidad: 'Incapacidad', permiso_con_pago: 'Permiso con pago', permiso_sin_pago: 'Permiso sin pago',
  ausencia: 'Ausencia', suspension: 'Suspensión', tardanza: 'Llegada tarde',
}
export const absenceInput = z.object({
  employeeId: id,
  kind: z.enum(ABSENCE_KINDS),
  dateFrom: payDate,
  dateTo: payDate,
  minutes: z.number().int().min(0).max(6000).default(0),
  note: optText(120),
}).refine((v) => v.dateTo >= v.dateFrom, { message: 'La fecha final no puede ser menor que la inicial.' })
  .refine((v) => v.kind !== 'tardanza' || v.minutes > 0, { message: 'Escriba los minutos de tardanza.' })

export const vacationInput = z.object({
  employeeId: id,
  serviceFrom: payDate,
  serviceTo: payDate,
  startDate: payDate,
  days: z.number().int().min(1).max(60),
})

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
  employeeId: id,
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
  employeeId: id,
  kind: z.enum(['concepto', 'hora_extra', 'horas']),
  conceptId: z.string().nullish().transform((v) => v || null),
  overtimeCode: z.string().nullish().transform((v) => v || null),
  quantity: z.string().trim().regex(/^\d{1,4}(\.\d{1,2})?$/, 'Cantidad inválida.').nullish().transform((v) => v || null),
  amount: payAmount.nullish().transform((v) => v || null),
  note: optText(120),
})
export type NoveltyInput = z.input<typeof noveltyInput>

export const payRunReason = z.object({ reason: z.string().trim().min(10, 'Escriba el motivo (al menos 10 caracteres).').max(200) })
