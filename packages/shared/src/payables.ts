// Request/response contracts for accounts-payable (docs/legacy/bancoc, docs/sistema/bancos-cxp.md).
// Browser-safe: only zod, decimal.js and other shared files.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { paymentApplicationInput } from './banking.js'
import { amountText, dateOrNull, idOrNull, isoDate, requiredText, textOrNull } from './fields.js'
import { qtyText } from './inventory.js'
import { ZERO, type Money } from './money.js'
import { isPeriod } from './period.js'

export const AP_EFFECTS = ['increase', 'decrease'] as const
export type ApEffect = (typeof AP_EFFECTS)[number]
export const AP_EFFECT_LABELS: Record<ApEffect, string> = {
  increase: 'Aumenta la deuda', decrease: 'Disminuye la deuda',
}

// ── Catalogs ────────────────────────────────────────────────────────────

export const apDocumentTypeInput = z.object({
  code: requiredText('el código', 5).transform((v) => v.toUpperCase()),
  name: requiredText('el nombre', 60),
  effect: z.enum(AP_EFFECTS),
  // Applies to another document of the supplier (credit and debit notes).
  isNote: z.boolean().default(false),
  // Document code of the Ministry of Finance ('03' = crédito fiscal): matches a DTE file
  // and decides whether the document goes to the VAT book (contract `taxBooks`).
  dteType: textOrNull(2),
})
export type ApDocumentType = z.output<typeof apDocumentTypeInput> & { id: string; isActive: boolean }

export const supplierTermsInput = z.object({
  accountId: idOrNull,
  expenseAccountId: idOrNull,
  creditDays: z.number().int().min(0).max(999).default(0),
  bankAccount: textOrNull(60),
})
export type SupplierTermsInput = z.input<typeof supplierTermsInput>
export type Supplier = {
  partyId: string; code: string; name: string; nrc: string | null; nit: string | null; isActive: boolean
  // Its own payable account, or null when it uses the empresa's default.
  accountId: string | null; accountCode: string | null
  // The account its documents post to; null when none is set anywhere.
  effectiveAccountId: string | null
  expenseAccountId: string | null; creditDays: number; isLargeTaxpayer: boolean; bankAccount: string | null
  balance: Money
}

// ── Documents ───────────────────────────────────────────────────────────

export const apCostLineInput = z.object({
  accountId: requiredText('la cuenta', 60), costCenterId: idOrNull,
  detail: z.string().trim().max(200).default(''), amount: amountText,
})
// Goods received with the purchase (contract `stock`); the total is what the invoice says.
export const apStockLineInput = z.object({
  itemId: requiredText('el producto', 60), warehouseId: requiredText('la bodega', 60),
  quantity: qtyText('Cantidad').refine((v) => new Decimal(v).gt(0), 'La cantidad debe ser mayor que cero.'),
  total: amountText,
  lotNo: textOrNull(30), expiresOn: dateOrNull,
})
export const apAmounts = z.object({
  taxable: amountText.default(ZERO), exempt: amountText.default(ZERO), vat: amountText.default(ZERO),
  vatWithheld: amountText.default(ZERO), vatPerceived: amountText.default(ZERO),
  incomeTax: amountText.default(ZERO), otherCharge: amountText.default(ZERO),
})
export type ApAmounts = z.output<typeof apAmounts>

export const apDocumentInput = apAmounts.extend({
  partyId: requiredText('el proveedor', 60),
  typeId: requiredText('el tipo de comprobante', 60),
  number: requiredText('el número de comprobante', 40),
  appliesToId: idOrNull,
  issueDate: isoDate, receivedDate: isoDate,
  // Omitted = received + the supplier's credit days.
  dueDate: dateOrNull,
  // Month of the VAT book; omitted = the month of the document.
  taxPeriod: z.string().refine((v) => v === '' || isPeriod(v), 'Período inválido (AAAA-MM).').transform((v) => v || null).nullish(),
  orderNo: textOrNull(20), withholdingNo: textOrNull(20), notes: textOrNull(250),
  generationCode: textOrNull(40), controlNo: textOrNull(40), seal: textOrNull(60),
  costLines: z.array(apCostLineInput).max(500).default([]),
  stockLines: z.array(apStockLineInput).max(500).default([]),
  // Debt that accounting already has when the empresa starts here: it never posts.
  isOpening: z.boolean().default(false),
  // Post its entry now; otherwise it waits for "Generar provisión".
  post: z.boolean().default(false),
})
export type ApDocumentInput = z.input<typeof apDocumentInput>

export const AP_VIEWS = ['all', 'open', 'overdue', 'unposted'] as const
export type ApView = (typeof AP_VIEWS)[number]
export const AP_VIEW_LABELS: Record<ApView, string> = {
  all: 'Todos', open: 'Con saldo', overdue: 'Vencidos', unposted: 'No provisionados',
}
export const apDocumentQuery = z.object({
  partyId: z.string().optional(), typeId: z.string().optional(),
  // Range of the date received (legacy "Documentos recibidos por fechas").
  from: isoDate.optional(), to: isoDate.optional(),
  dueFrom: isoDate.optional(), dueTo: isoDate.optional(),
  view: z.enum(AP_VIEWS).default('all'), q: z.string().trim().max(60).optional(),
})

export type ApDocumentSummary = ApAmounts & {
  id: string; partyId: string; partyCode: string; partyName: string
  typeId: string; typeCode: string; typeName: string; effect: ApEffect; isNote: boolean; number: string
  appliesToId: string | null; appliesToNumber: string | null
  issueDate: string; receivedDate: string; dueDate: string
  total: Money
  // Debit notes, credit notes and payments applied, and what is left to pay today.
  debits: Money; credits: Money; paid: Money; balance: Money
  posted: boolean; isOpening: boolean; hasStock: boolean; quedanId: string | null; quedanNumber: string | null
  status: 'open' | 'voided'; voidReason: string | null; reversedOn: string | null
}
export type ApMovement = {
  kind: 'payment' | 'note'; id: string; date: string; reference: string; reason: string | null
  effect: ApEffect; amount: Money; manual: boolean
}
export type ApDocument = ApDocumentSummary & {
  taxPeriod: string | null
  orderNo: string | null; withholdingNo: string | null; notes: string | null
  generationCode: string | null; controlNo: string | null; seal: string | null
  costLines: { accountId: string; accountCode: string; accountName: string; costCenterId: string | null; detail: string; amount: Money }[]
  stockLines: { itemId: string; warehouseId: string; quantity: string; total: Money; lotNo: string | null; expiresOn: string | null }[]
  // The whole entry it posts (or will post) with its automatic lines.
  entryLines: { accountId: string | null; accountCode: string; accountName: string; detail: string; debit: Money; credit: Money }[]
  entry: { entryId: string; number: string; period: string } | null
  batchId: string | null
  movements: ApMovement[]
  editable: boolean
}

// ── Provision, payments, quedan ─────────────────────────────────────────

export const provisionInput = z.object({
  documentIds: z.array(z.string().min(1)).min(1, 'Elija al menos un documento.').max(1000),
  date: isoDate,
  concept: z.string().trim().max(120).default(''),
  mode: z.enum(['lote', 'documento']).optional(),
})
export type ProvisionInput = z.input<typeof provisionInput>
export type ProvisionBatch = {
  id: string; number: string; date: string; concept: string; documents: number; total: Money
  status: 'posted' | 'voided'; entry: { entryId: string; number: string; period: string } | null
}

// Payment without a bank document (legacy "Cancelación de comprobantes").
export const manualPaymentInput = z.object({
  partyId: requiredText('el proveedor', 60), date: isoDate,
  reference: requiredText('la referencia', 60),
  // With a counterpart account it posts an entry; without one the reason is required.
  counterAccountId: idOrNull,
  reason: textOrNull(200),
  applications: z.array(paymentApplicationInput).min(1, 'Elija al menos un documento.').max(500),
}).refine((v) => !!v.counterAccountId || !!v.reason, {
  message: 'Elija la cuenta de contrapartida o escriba el motivo del pago registrado por fuera.', path: ['reason'],
})
export type ManualPaymentInput = z.input<typeof manualPaymentInput>

export const quedanInput = z.object({
  partyId: requiredText('el proveedor', 60), date: isoDate, payOn: isoDate,
  notes: textOrNull(200),
  documentIds: z.array(z.string().min(1)).min(1, 'Elija al menos un documento.').max(200),
})
export type QuedanInput = z.input<typeof quedanInput>
export type Quedan = {
  id: string; number: string; date: string; payOn: string; partyId: string; partyCode: string; partyName: string
  notes: string | null; status: 'open' | 'voided'; total: Money
  documents: { id: string; typeCode: string; number: string; issueDate: string; total: Money; balance: Money }[]
}

// What banking sees of a document it can pay (contract `payables`).
export type ApOpenDocument = {
  id: string; typeCode: string; number: string; issueDate: string; dueDate: string; total: Money; balance: Money
}
