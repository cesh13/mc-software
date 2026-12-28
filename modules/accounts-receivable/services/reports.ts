import { and, eq } from 'drizzle-orm'
import {
  addMoney, AGING_BUCKETS, AR_KIND_LABELS, compareMoney, isZeroMoney, RECEIPT_FORM_LABELS, subMoney,
  type ArAgingRow, type ArStatement, type DueRow, type Money, type ArStatementRow,
} from '@accounting/shared'
import { ptyPartiesRef as p } from '../refs.js'
import { arDocuments, arReceipts } from '../schema.js'
import { MODULE, settingsOf, type Ctx } from '../lib/context.js'
import { applied, documentsAt, isDebit, openAmount, partyBalance, receiptsAt, unapplied } from './balances.js'
import { isPostdated, listReceipts } from './receipts.js'

const DAY = 86_400_000
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)
const dayBefore = (iso: string) => new Date(Date.parse(iso) - DAY).toISOString().slice(0, 10)

export function statement(ctx: Ctx, partyId: string, from: string, to: string): ArStatement {
  const opening = partyBalance(ctx, partyId, dayBefore(from))
  const moves: Omit<ArStatementRow, 'balance'>[] = []
  // A document voided in a later month counted until then: its reversal is shown on that day.
  const push = (row: { date: string; voidedOn: string | null }, kind: string, number: string, concept: string | null, debit: boolean, amount: Money) => {
    if (row.voidedOn && row.voidedOn <= row.date) return
    const line = (date: string, isDebitLine: boolean, label: string) =>
      date >= from && date <= to && moves.push({ date, kind: label, number, concept, debit: isDebitLine ? amount : '0.00', credit: isDebitLine ? '0.00' : amount })
    line(row.date, debit, kind)
    if (row.voidedOn) line(row.voidedOn, !debit, `Reversión de ${kind.toLowerCase()}`)
  }
  for (const d of allDocuments(ctx, partyId)) push(d, AR_KIND_LABELS[d.kind], d.number, d.concept, isDebit(d.kind), d.total)
  for (const r of allReceipts(ctx, partyId)) {
    push(r, `Recibo (${RECEIPT_FORM_LABELS[r.form].toLowerCase()})`, r.number, r.checkNumber ? `Cheque ${r.checkNumber} ${r.bank}` : r.reference, false, r.amount)
  }
  let balance = opening
  const rows = moves.sort((x, y) => x.date.localeCompare(y.date)).map((m) => {
    balance = subMoney(addMoney(balance, m.debit), m.credit)
    return { ...m, balance }
  })
  const postdated = addMoney(...receiptsAt(ctx, partyId, to).filter((r) => r.checkStatus === 'cartera' && isPostdated(r) && r.checkDate! > to).map((r) => r.amount))
  return { opening, rows, closing: balance, postdated }
}

// Everything, voided included.
const allDocuments = (ctx: Ctx, partyId: string) =>
  ctx.db.select().from(arDocuments).where(and(eq(arDocuments.empresaId, ctx.empresaId), eq(arDocuments.partyId, partyId))).all()
const allReceipts = (ctx: Ctx, partyId: string) =>
  ctx.db.select().from(arReceipts).where(and(eq(arReceipts.empresaId, ctx.empresaId), eq(arReceipts.partyId, partyId))).all()

function partyNames(ctx: Ctx) {
  return new Map(ctx.db.select({ id: p.id, code: p.code, name: p.name }).from(p).where(eq(p.empresaId, ctx.empresaId)).all().map((x) => [x.id, x]))
}

export function aging(ctx: Ctx, at: string, base: 'fecha' | 'vencimiento'): ArAgingRow[] {
  const used = applied(ctx, at)
  const names = partyNames(ctx)
  const rows = new Map<string, ArAgingRow>()
  const rowOf = (partyId: string) => {
    const known = rows.get(partyId)
    if (known) return known
    const x = names.get(partyId)
    const row: ArAgingRow = { partyId, code: x?.code ?? '', name: x?.name ?? '', buckets: AGING_BUCKETS.map(() => '0.00'), credits: '0.00', total: '0.00' }
    rows.set(partyId, row)
    return row
  }
  for (const d of documentsAt(ctx, undefined, at)) {
    const open = openAmount(d, used)
    if (isZeroMoney(open)) continue
    const row = rowOf(d.partyId)
    if (!isDebit(d.kind)) row.credits = addMoney(row.credits, open)
    else {
      const days = daysBetween(base === 'vencimiento' ? d.dueDate ?? d.date : d.date, at)
      const n = Math.min(Math.max(Math.ceil(days / 30) - 1, 0), AGING_BUCKETS.length - 1)
      row.buckets[n] = addMoney(row.buckets[n]!, open)
    }
  }
  for (const r of receiptsAt(ctx, undefined, at)) {
    const left = unapplied(r, used)
    if (!isZeroMoney(left)) rowOf(r.partyId).credits = addMoney(rowOf(r.partyId).credits, left)
  }
  for (const row of rows.values()) row.total = subMoney(addMoney(...row.buckets), row.credits)
  return [...rows.values()].sort((x, y) => x.name.localeCompare(y.name, 'es'))
}

// Documents that fall due up to a date, the most overdue first.
export function dueDocuments(ctx: Ctx, at: string, to: string): DueRow[] {
  const used = applied(ctx, at)
  const names = partyNames(ctx)
  return documentsAt(ctx, undefined, at).filter((d) => isDebit(d.kind) && (d.dueDate ?? d.date) <= to && !isZeroMoney(openAmount(d, used))).map((d) => {
    const dueDate = d.dueDate ?? d.date
    return {
      documentId: d.id, number: d.number, date: d.date, dueDate, partyId: d.partyId, partyName: names.get(d.partyId)?.name ?? '',
      daysLate: Math.max(daysBetween(dueDate, at), 0), balance: openAmount(d, used),
    }
  }).sort((x, y) => x.dueDate.localeCompare(y.dueDate) || x.partyName.localeCompare(y.partyName, 'es'))
}

// Cash received from one customer in the month at or over the amount to report.
export function largeCash(ctx: Ctx, from: string, to: string) {
  const min = settingsOf(ctx).get<string>(MODULE, 'cashReportAmount')
  const by = new Map<string, { partyId: string; partyName: string; receipts: number; amount: Money }>()
  for (const r of listReceipts(ctx, { from, to, form: 'EF' })) {
    if (r.status !== 'vigente') continue
    const prev = by.get(r.partyId) ?? { partyId: r.partyId, partyName: r.partyName, receipts: 0, amount: '0.00' }
    by.set(r.partyId, { ...prev, receipts: prev.receipts + 1, amount: addMoney(prev.amount, r.amount) })
  }
  return { min, rows: [...by.values()].filter((x) => compareMoney(x.amount, min) >= 0) }
}
