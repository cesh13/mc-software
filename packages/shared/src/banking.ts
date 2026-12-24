// Request/response contracts for banking (docs/legacy/bancoc, docs/sistema/bancos-cxp.md).
// Browser-safe: only zod, decimal.js and other shared files.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import {
  amountText, dateOrNull, idOrNull, isoDate, positiveAmount, requiredText, signedAmount, textOrNull,
} from './fields.js'
import { ZERO, toMoney, type Money } from './money.js'

export const BNK_ACCOUNT_KINDS = ['caja', 'corriente', 'ahorros', 'plazo', 'otra'] as const
export type BnkAccountKind = (typeof BNK_ACCOUNT_KINDS)[number]
export const BNK_ACCOUNT_KIND_LABELS: Record<BnkAccountKind, string> = {
  caja: 'Caja', corriente: 'Corriente', ahorros: 'Ahorros', plazo: 'A plazo', otra: 'Otra',
}

// What a transaction type is (legacy TMOV flags).
export const BNK_TYPE_KINDS = ['check', 'deposit', 'debit_note', 'credit_note', 'transfer', 'other'] as const
export type BnkTypeKind = (typeof BNK_TYPE_KINDS)[number]
export const BNK_TYPE_KIND_LABELS: Record<BnkTypeKind, string> = {
  check: 'Cheque', deposit: 'Remesa', debit_note: 'Nota de cargo', credit_note: 'Nota de abono',
  transfer: 'Transferencia', other: 'Otro',
}
export const BNK_DIRECTIONS = ['in', 'out'] as const
export type BnkDirection = (typeof BNK_DIRECTIONS)[number]
export const BNK_DIRECTION_LABELS: Record<BnkDirection, string> = { in: 'Entra dinero', out: 'Sale dinero' }
// The direction each kind must have; 'other' is free.
export const BNK_KIND_DIRECTION: Record<BnkTypeKind, BnkDirection | null> = {
  check: 'out', deposit: 'in', debit_note: 'out', credit_note: 'in', transfer: 'out', other: null,
}

const catalogCode = (max: number) =>
  requiredText('el código', max).transform((v) => v.toUpperCase())

// ── Catalogs ────────────────────────────────────────────────────────────

export const bankInput = z.object({ code: catalogCode(5), name: requiredText('el nombre', 60) })
export type Bank = z.output<typeof bankInput> & { id: string; isActive: boolean }

export const bankAccountInput = z.object({
  bankId: requiredText('el banco', 60),
  number: requiredText('el número de cuenta', 30),
  name: requiredText('la descripción', 60),
  kind: z.enum(BNK_ACCOUNT_KINDS),
  glAccountId: requiredText('la cuenta contable', 60),
  openingBalance: signedAmount.default(ZERO),
  // No document can be dated on or before this day (legacy FECHASAL).
  openingDate: isoDate,
  openedOn: dateOrNull,
  maturityDate: dateOrNull,
  interestRate: z.string().trim().regex(/^(\d{1,3}(\.\d{1,4})?)?$/, 'Tasa inválida.').transform((v) => (v === '' ? null : v)).nullish(),
  // Suggestion only: the check number is validated against the documents.
  nextCheckNumber: z.string().trim().regex(/^(\d{1,10})?$/, 'El correlativo lleva solo dígitos.').transform((v) => (v === '' ? null : v)).nullish(),
  liofExempt: z.boolean().default(false),
  affectsAvailability: z.boolean().default(true),
  notes: textOrNull(250),
})
export type BankAccountInput = z.input<typeof bankAccountInput>
export type BankAccount = {
  id: string; code: string; number: string; name: string; bankId: string; bankCode: string; bankName: string
  kind: BnkAccountKind; glAccountId: string; glAccountCode: string; glAccountName: string
  openingBalance: Money; openingDate: string; openedOn: string | null; maturityDate: string | null
  interestRate: string | null; nextCheckNumber: string | null; liofExempt: boolean; affectsAvailability: boolean
  notes: string | null; isActive: boolean
}

export const transactionTypeInput = z.object({
  code: catalogCode(7), name: requiredText('el nombre', 40),
  kind: z.enum(BNK_TYPE_KINDS), direction: z.enum(BNK_DIRECTIONS),
  entryTypeId: requiredText('el tipo de partida', 60),
})
export type TransactionType = z.output<typeof transactionTypeInput> & { id: string; isActive: boolean }

// ── Documents ───────────────────────────────────────────────────────────

export const bankLineInput = z.object({
  accountId: requiredText('la cuenta', 60),
  costCenterId: idOrNull,
  detail: z.string().trim().max(200).default(''),
  debit: amountText.default(ZERO),
  credit: amountText.default(ZERO),
})
export const paymentApplicationInput = z.object({
  documentId: requiredText('el documento', 60), amount: positiveAmount,
})
export const bankDocumentInput = z.object({
  accountId: requiredText('la cuenta bancaria', 60),
  typeId: requiredText('la operación', 60),
  // Omitted = the next one: the account's check number, or a running number.
  number: z.string().trim().max(20, 'El número admite hasta 20 caracteres.').optional(),
  date: isoDate,
  amount: positiveAmount,
  payeeName: textOrNull(100),
  concept: z.string().trim().max(200).default(''),
  partyId: idOrNull,
  // Transfers between own accounts: the bank account that receives.
  destAccountId: idOrNull,
  postDatedFor: dateOrNull,
  // Tax on financial operations, a separate charge on the same account.
  liofAmount: amountText.default(ZERO),
  // Supplier documents this payment cancels (accounts-payable).
  payments: z.array(paymentApplicationInput).max(500).default([]),
  // Counterpart lines. The bank, supplier and tax lines are added by the server.
  lines: z.array(bankLineInput).max(500).default([]),
})
export type BankDocumentInput = z.input<typeof bankDocumentInput>
export const moduleVoidInput = z.object({
  reason: requiredText('el motivo', 200),
  // Only used when the month of the document is closed.
  date: dateOrNull,
})
export type ModuleVoidInput = z.input<typeof moduleVoidInput>
export const changeNumberInput = z.object({ number: requiredText('el número', 20) })
export const linkDocumentInput = z.object({
  accountId: requiredText('la cuenta bancaria', 60),
  lineId: requiredText('la línea', 60),
  typeId: requiredText('la operación', 60),
  number: z.string().trim().max(20).optional(),
  payeeName: textOrNull(100),
})
export type LinkDocumentInput = z.input<typeof linkDocumentInput>

export const bankDocumentQuery = z.object({
  from: isoDate.optional(), to: isoDate.optional(),
  accountId: z.string().optional(), typeId: z.string().optional(),
  kind: z.enum(BNK_TYPE_KINDS).optional(), partyId: z.string().optional(),
  // Part of the number, payee or concept (legacy "Consulta de cheque").
  q: z.string().trim().max(60).optional(),
})

export type BnkDocumentStatus = 'issued' | 'voided'
export type BankDocumentSummary = {
  id: string; accountId: string; accountNumber: string; accountName: string
  typeId: string; typeCode: string; typeName: string; kind: BnkTypeKind; direction: BnkDirection
  number: string; date: string; amount: Money; liofAmount: Money
  payeeName: string | null; concept: string; partyId: string | null; partyName: string | null
  destAccountId: string | null; destAccountNumber: string | null
  postDatedFor: string | null; status: BnkDocumentStatus; voidReason: string | null
  // Day of the reversal when it was voided after its month was closed.
  reversedOn: string | null
  printed: boolean; reconciled: boolean; isLinked: boolean
}
export type BankDocumentLine = {
  lineNo: number; accountId: string; accountCode: string; accountName: string
  costCenterId: string | null; costCenterCode: string | null; detail: string; debit: Money; credit: Money
}
export type BankDocument = BankDocumentSummary & {
  lines: BankDocumentLine[]
  // Counterpart lines as captured, to modify the document.
  manualLines: { accountId: string; costCenterId: string | null; detail: string; debit: Money; credit: Money }[]
  payments: { documentId: string; typeCode: string; number: string; amount: Money }[]
  entry: { entryId: string; number: string; period: string } | null
  editable: boolean
  signedOn: string | null; deliveredOn: string | null; receivedBy: string | null; cashed: boolean
}

// round(amount × rate%, 2) when the amount goes over the threshold (legacy §4.6).
export function calcLiof(amount: string, rate: string, threshold: string): Money {
  const a = new Decimal(amount || 0)
  if (!new Decimal(rate || 0).gt(0) || !a.gt(threshold || 0)) return ZERO
  return toMoney(a.mul(rate).div(100))
}
