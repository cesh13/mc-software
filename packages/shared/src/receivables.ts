// Accounts receivable: contract `receivables` (contratos.md §4) and screen types. Browser-safe.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { isIsoDate } from './period.js'
import type { Money } from './money.js'

// ── Contract ────────────────────────────────────────────────────────────
export type ChargeKind = 'invoice' | 'debit_note' | 'credit_note'
export type ReceivableRef = { source: 'ventas'; sourceRef: string }
export type ChargeRequest = ReceivableRef & {
  partyId: string
  kind: ChargeKind
  taxKind: 'C' | 'F' | 'E'
  number: string
  date: string
  dueDate: string | null
  total: Money
  // Notes: the sale they correct. A credit note is applied to it up to its balance.
  appliesToSourceRef?: string | null
  salespersonId?: string | null
  entryId?: string | null
  // Cash sale: the receipt is created and applied in the same act (CXC 25).
  cash?: { code: string; reference: string | null } | null
}
export type CustomerTerms = {
  partyId: string
  creditLimit: Money | null
  creditDays: number
  salespersonId: string | null
  accountId: string | null
  priceListId: string | null
  isExempt: boolean
  isSuspended: boolean
  notes: string | null
}
export type CreditCheck = {
  level: 'ok' | 'aviso' | 'bloqueo'
  messages: string[]
  balance: Money
  overdue: Money
  limit: Money | null
}

// ── Requests ────────────────────────────────────────────────────────────
const date = z.string().refine(isIsoDate, 'Fecha inválida.')
const amount = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Monto inválido.').refine((v) => new Decimal(v).gt(0), 'El monto debe ser mayor que cero.')
const text = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`).transform((v) => v || null).nullish().transform((v) => v ?? null)
const id = z.string().nullish().transform((v) => v || null)

export const customerTermsInput = z.object({
  creditLimit: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Límite inválido.').nullish().transform((v) => v || null),
  creditDays: z.number().int().min(0).max(365).default(0),
  salespersonId: id, accountId: id, priceListId: id,
  isExempt: z.boolean().default(false),
  isSuspended: z.boolean().default(false),
  notes: text(300),
})
export type CustomerTermsInput = z.input<typeof customerTermsInput>

// Not 'DE': in the legacy that code is a document returned uncollected.
export const RECEIPT_FORMS = ['EF', 'CH', 'DP', 'TR'] as const
export type ReceiptForm = (typeof RECEIPT_FORMS)[number]
export const RECEIPT_FORM_LABELS: Record<ReceiptForm, string> = { EF: 'Efectivo', CH: 'Cheque', DP: 'Depósito', TR: 'Transferencia' }

export const receiptInput = z.object({
  clientRef: z.string().trim().min(8).max(64).optional(),
  partyId: z.string().min(1, 'Elija el cliente.'),
  date,
  form: z.enum(RECEIPT_FORMS, { error: 'Elija la forma de pago.' }),
  amount,
  // DP and TR: the bank account where the money arrived.
  accountId: id,
  bank: text(60),
  checkNumber: text(30),
  // Date the check can be cashed; after the receipt date it is a postdated check.
  checkDate: date.nullish().transform((v) => v || null),
  reference: text(60),
  collectorId: id,
  notes: text(300),
  // What is not applied stays as the customer's advance.
  applications: z.array(z.object({ documentId: z.string().min(1), amount })).max(200).default([]),
}).superRefine((v, ctx) => {
  const need = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  if (v.form === 'CH' && !v.bank) need('bank', 'Escriba el banco del cheque.')
  if (v.form === 'CH' && !v.checkNumber) need('checkNumber', 'Escriba el número de cheque.')
  if ((v.form === 'DP' || v.form === 'TR') && !v.accountId) need('accountId', 'Elija la cuenta de banco.')
})
export type ReceiptInput = z.input<typeof receiptInput>
export type ReceiptValues = z.output<typeof receiptInput>

// Charges (C6) and credits (A5) that do not come from an invoice.
export const manualDocumentInput = z.object({
  kind: z.enum(['charge', 'credit'], { error: 'Elija cargo o abono.' }),
  partyId: z.string().min(1, 'Elija el cliente.'),
  date,
  dueDate: date.nullish().transform((v) => v || null),
  total: amount,
  concept: z.string().trim().min(3, 'Escriba el concepto.').max(200),
  counterAccountId: z.string().min(1, 'Elija la contrapartida.'),
  applications: z.array(z.object({ documentId: z.string().min(1), amount })).max(200).default([]),
})
export type ManualDocumentInput = z.input<typeof manualDocumentInput>
export type ManualDocumentValues = z.output<typeof manualDocumentInput>

export const applyInput = z.object({
  creditType: z.enum(['receipt', 'document']),
  creditId: z.string().min(1),
  date,
  applications: z.array(z.object({ documentId: z.string().min(1), amount })).min(1, 'Indique a qué documento se aplica.'),
})
export type ApplyInput = z.input<typeof applyInput>

export const reasonInput = z.object({ reason: z.string().trim().min(5, 'Escriba el motivo (al menos 5 letras).').max(200), date: date.optional() })

export const depositInput = z.object({
  date,
  accountId: z.string().min(1, 'Elija la cuenta de banco.'),
  collectorId: id,
  reference: text(60),
  receiptIds: z.array(z.string()).min(1, 'Elija al menos un recibo.'),
})
export type DepositInput = z.input<typeof depositInput>

export const salespersonInput = z.object({
  code: z.string().trim().min(1, 'El código es obligatorio.').max(10),
  name: z.string().trim().min(1, 'El nombre es obligatorio.').max(100),
})

// ── Responses ───────────────────────────────────────────────────────────
export type Salesperson = { id: string; code: string; name: string; isActive: boolean }
export type ArDocKind = ChargeKind | 'charge' | 'credit'
export const AR_KIND_LABELS: Record<ArDocKind, string> = {
  invoice: 'Factura', debit_note: 'Nota de débito', credit_note: 'Nota de crédito', charge: 'Cargo', credit: 'Abono',
}
export type ArDocument = {
  id: string; kind: ArDocKind; number: string; date: string; dueDate: string | null; partyId: string; partyName: string
  total: Money; balance: Money; concept: string | null; source: string; sourceRef: string | null; status: 'vigente' | 'anulado'
}
export type CheckStatus = 'cartera' | 'depositado' | 'rechazado'
export type Receipt = {
  id: string; number: string; date: string; partyId: string; partyName: string; form: ReceiptForm; amount: Money; unapplied: Money
  bank: string | null; checkNumber: string | null; checkDate: string | null; checkStatus: CheckStatus | null
  depositId: string | null; reference: string | null; notes: string | null; status: 'vigente' | 'anulado'; source: string | null
  applications: { documentId: string; number: string; amount: Money }[]
}
export type ArApplication = { id: string; date: string; amount: Money; from: 'recibo' | 'abono'; number: string }
export type Deposit = {
  id: string; number: string; date: string; accountId: string; reference: string | null; cash: Money; checks: Money; total: Money
  status: 'vigente' | 'anulado'; receipts: number
}
export type ArStatementRow = { date: string; kind: string; number: string; concept: string | null; debit: Money; credit: Money; balance: Money }
export type ArStatement = { opening: Money; rows: ArStatementRow[]; closing: Money; postdated: Money }
export const AGING_BUCKETS = ['0-30', '31-60', '61-90', '91-120', '121-150', '151-180', '181+'] as const
export type ArAgingRow = { partyId: string; code: string; name: string; buckets: Money[]; credits: Money; total: Money }
export type DueRow = { documentId: string; number: string; date: string; dueDate: string; partyId: string; partyName: string; daysLate: number; balance: Money }
export type LargeCash = { min: Money; rows: { partyId: string; partyName: string; receipts: number; amount: Money }[] }
