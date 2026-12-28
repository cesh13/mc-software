import { addMoney, isZeroMoney, subMoney, ZERO, type Money, type PostLine } from '@accounting/shared'
import { RuleError, type Ctx } from '@accounting/shared/server'
import { bankAccounts, transactionTypes } from './catalogs.js'
import { ledgerOf, liofAccount, SOURCE, type DocRow } from './common.js'

export type ManualLine = { accountId: string; costCenterId?: string | null; detail: string; debit: Money; credit: Money }
type Debit = { accountId: string; amount: Money }

// How the document reads in the ledger: 'CH # 000123 JUAN PEREZ'.
export const reference = (doc: DocRow, typeCode: string) => `${typeCode} # ${doc.number}`

// The whole entry: bank, tax, destination account and suppliers are added here;
// the person only captures the counterpart (legacy "F12 completa" made automatic).
function entryLines(ctx: Ctx, doc: DocRow, typeCode: string, manual: ManualLine[], payments: Debit[]): PostLine[] {
  const bank = bankAccounts.row(ctx, doc.accountId)
  const detail = [reference(doc, typeCode), doc.payeeName].filter(Boolean).join(' ').slice(0, 200)
  const side = (accountId: string, amount: Money, isDebit: boolean): PostLine =>
    ({ accountId, detail, debit: isDebit ? amount : ZERO, credit: isDebit ? ZERO : amount })
  const incoming = doc.direction === 'in'
  const lines: PostLine[] = manual.map((l) => ({ ...l, detail: l.detail || detail }))
  for (const p of payments) lines.push(side(p.accountId, p.amount, true))
  if (doc.destAccountId) lines.push(side(bankAccounts.row(ctx, doc.destAccountId).glAccountId, doc.amount, true))
  if (!isZeroMoney(doc.liofAmount)) lines.push(side(liofAccount(ctx), doc.liofAmount, true))
  const own = side(bank.glAccountId, addMoney(doc.amount, doc.liofAmount), incoming)
  return incoming ? [own, ...lines] : [...lines, own]
}

function assertBalanced(lines: PostLine[]): void {
  const diff = subMoney(addMoney(...lines.map((l) => l.debit)), addMoney(...lines.map((l) => l.credit)))
  if (lines.length < 2) throw new RuleError('Falta la contrapartida: escriba a qué cuenta se aplica el movimiento.', 409, 'counterpart_missing')
  if (!isZeroMoney(diff)) {
    throw new RuleError(`La partida no cuadra por ${diff.replace('-', '')}: revise la contrapartida.`, 409, 'unbalanced')
  }
}

export function postEntry(ctx: Ctx, doc: DocRow, manual: ManualLine[], payments: Debit[], replace: boolean) {
  const type = transactionTypes.get(ctx, doc.typeId)
  const lines = entryLines(ctx, doc, type.code, manual, payments)
  assertBalanced(lines)
  const concept = (doc.concept || [reference(doc, type.code), doc.payeeName].filter(Boolean).join(' ')).slice(0, 120)
  const ledger = ledgerOf(ctx)
  const req = { source: SOURCE, sourceRef: doc.id, entryTypeId: type.entryTypeId, date: doc.date, concept, lines }
  return replace ? ledger.replace(req) : ledger.post(req)
}
