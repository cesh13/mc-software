// Contract `dte` (docs/sistema/contratos.md §6): electronic tax documents. Browser-safe.
import { z } from 'zod'
import type { Money } from './money.js'

export const DTE_TYPES = ['01', '03', '05', '06', '11'] as const
export type DteType = (typeof DTE_TYPES)[number]
export const DTE_TYPE_LABELS: Record<DteType, string> = {
  '01': 'Factura', '03': 'Comprobante de crédito fiscal', '05': 'Nota de crédito', '06': 'Nota de débito', '11': 'Factura de exportación',
}
export const DTE_STATES = [
  'pendiente', 'firmado', 'enviado', 'aceptado', 'rechazado', 'contingencia', 'invalidacion_pendiente', 'invalidado', 'descartado',
] as const
export type DteState = (typeof DTE_STATES)[number]
export const DTE_STATE_LABELS: Record<DteState, string> = {
  pendiente: 'Pendiente de enviar', firmado: 'Firmado, por enviar', enviado: 'Enviado, sin respuesta', aceptado: 'Aceptado por Hacienda',
  rechazado: 'Rechazado por Hacienda', contingencia: 'En contingencia', invalidacion_pendiente: 'Invalidación en trámite',
  invalidado: 'Invalidado', descartado: 'Descartado',
}

// 'simulado' never leaves the machine. The other two are Hacienda's environments.
export const DTE_ENVIRONMENTS = ['simulado', 'pruebas', 'produccion'] as const
export type DteEnvironment = (typeof DTE_ENVIRONMENTS)[number]

// 'autorizado': per point of sale and type; only with a resolution from Hacienda.
export const DTE_NUMBERING_SCOPES = ['empresa', 'establecimiento', 'autorizado'] as const
export type DteNumberingScope = (typeof DTE_NUMBERING_SCOPES)[number]
export const DTE_NUMBERING_LABELS: Record<DteNumberingScope, string> = {
  empresa: 'Uno para toda la empresa', establecimiento: 'Uno por establecimiento',
  autorizado: 'Uno por punto de venta y tipo de documento (requiere resolución de Hacienda)',
}

export type DteAddress = { department: string; municipality: string; district: string; line: string }
export type DteReceptor = {
  name: string
  tradeName?: string | null
  // CAT-022: 36 NIT, 13 DUI, 37 other, 03 passport, 02 resident card.
  docType: string | null
  docNumber: string | null
  nrc?: string | null
  activityCode?: string | null
  address?: DteAddress | null
  phone?: string | null
  email?: string | null
  // Exports.
  countryCode?: string | null
  isCompany?: boolean
}
// Amounts are exact decimal strings, already calculated and rounded by the issuer.
export type DteLine = {
  // CAT-011: 1 goods, 2 services, 3 both, 4 other charges.
  itemType: 1 | 2 | 3 | 4
  code: string | null
  description: string
  unitCode: string
  quantity: string
  unitPrice: string
  discount: Money
  nonSubject: Money
  exempt: Money
  // As priced: a factura (01) includes VAT.
  taxable: Money
  vat: Money
}
export type DteSummary = {
  nonSubject: Money
  exempt: Money
  // As priced, like the lines.
  taxable: Money
  discount: Money
  vat: Money
  vatWithheld: Money
  vatPerceived: Money
  freight?: Money
  insurance?: Money
  total: Money
  condition: 'contado' | 'credito'
  payment: { code: string; reference: string | null; days: number | null }
  notes?: string | null
}
export type DteRef = { source: 'ventas'; sourceRef: string }
export type DteIssueRequest = DteRef & {
  type: DteType
  establishmentId: string
  date: string
  time: string // HH:MM:SS, El Salvador
  receptor: DteReceptor | null
  lines: DteLine[]
  summary: DteSummary
  // 05 and 06: the document they correct.
  related?: DteRef | null
  export?: { itemKind: 1 | 2 | 3; customsOffice: string | null; regimeType: string | null; regime: string | null; incoterm: string | null } | null
}
export type DteIssued = { dteDocumentId: string; controlNo: string; generationCode: string }
export type DteStatus = DteIssued & {
  type: DteType
  environment: DteEnvironment
  state: DteState
  seal: string | null
  rejection: { code: string | null; message: string } | null
  // Rejected documents: until when Hacienda takes the correction (24 hours).
  correctBy: string | null
  issuedAt: string
  acceptedAt: string | null
  attempts: number
  nextAttemptAt: string | null
  // Address encoded in the QR of the printed copy.
  qrUrl: string
  // Accepted, or issued in contingency: it can be handed over as a tax document.
  isDeliverable: boolean
}
export type DteInvalidationRequest = {
  kind: '1' | '2' | '3'
  reason: string
  replacement?: DteRef | null
  requester?: { name: string; docType: string; docNumber: string } | null
}

// ── Screens ─────────────────────────────────────────────────────────────
export const dteEstablishmentInput = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio.').max(80),
  code: z.string().trim().toUpperCase().regex(/^[MBSP]\d{3}$/, 'Código de 4 caracteres: M, B, S o P y tres dígitos (por ejemplo M001).'),
  pos: z.string().trim().toUpperCase().regex(/^P\d{3}$/, 'Código de 4 caracteres: P y tres dígitos (por ejemplo P001).'),
  phone: z.string().trim().max(30).nullish().transform((v) => v || null),
  address: z.string().trim().max(200).nullish().transform((v) => v || null),
})
export type DteEstablishmentInput = z.input<typeof dteEstablishmentInput>
export type DteEstablishment = z.output<typeof dteEstablishmentInput> & { id: string; isActive: boolean; contingencyId: string | null }

export const CONTINGENCY_TYPES = {
  '1': 'No disponibilidad del sistema de Hacienda', '2': 'No disponibilidad del sistema del emisor',
  '3': 'Falla en el servicio de Internet', '4': 'Falla en el servicio de energía eléctrica', '5': 'Otro motivo',
} as const
export const contingencyInput = z.object({
  type: z.enum(['1', '2', '3', '4', '5'], { error: 'Elija la causa.' }),
  reason: z.string().trim().max(500).default(''),
}).refine((v) => v.type !== '5' || v.reason.length >= 5, { message: 'Explique el motivo.', path: ['reason'] })

// Write-only: the stored values are never returned.
export const dteCredentialsInput = z.object({
  environment: z.enum(['pruebas', 'produccion']),
  user: z.string().trim().min(1).max(100).optional(),
  password: z.string().min(1).max(200).optional(),
  certificate: z.string().min(50).max(60_000).optional(),
  certificatePassword: z.string().min(1).max(200).optional(),
})
export type DteRow = DteStatus & {
  number: string | null; sourceRef: string; receptorName: string | null; total: Money; establishment: string
  // Last day Hacienda accepts its invalidation; null when not accepted yet.
  invalidateUntil: string | null
}
export type DteAttempt = { id: string; at: string; action: string; outcome: string; code: string | null; message: string | null }
