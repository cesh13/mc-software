import { and, eq, lte } from 'drizzle-orm'
import {
  addMoney, agingBucket, agingLabels, compareMoney, daysBetween, isZeroMoney, nextFriday, subMoney, ZERO,
  type Aging, type agingQuery, type AgingRow, type ApControl, type Money, type ScheduleWeek, type SupplierStatementLine, type SupplierStatement,
} from '@accounting/shared'
import { accountNames, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { ptyPartiesRef as party } from '../refs.js'
import { apDocuments as d, apDocumentTypes as t, apProvisions as b } from '../schema.js'
import { balancesAt, paymentLines } from './balances.js'
import { countsAt, ledgerOf, payableAccountOf, setting, supplierRow } from './common.js'
import { listDocuments } from './documents-read.js'

const documents = (ctx: Ctx, to: string, partyId?: string) => ctx.db.select({ doc: d, partyCode: party.code, partyName: party.name, typeCode: t.code })
  .from(d).innerJoin(party, eq(party.id, d.partyId)).innerJoin(t, eq(t.id, d.typeId))
  .where(and(eq(d.empresaId, ctx.empresaId), lte(d.receivedDate, to), partyId ? eq(d.partyId, partyId) : undefined)).all()

// Balances by age as they were on any past day (legacy "Análisis de vencimientos").
export function agingReport(ctx: Ctx, f: z.output<typeof agingQuery>): Aging {
  const limits = setting<number[]>(ctx, 'agingLimits')
  const labels = agingLabels(limits)
  const docs = documents(ctx, f.at, f.partyId)
  const balances = balancesAt(ctx, docs.map((r) => r.doc), f.at)
  const rows = new Map<string, AgingRow>()
  const out: Aging['documents'] = []
  for (const { doc: x, partyCode, partyName, typeCode } of docs) {
    const { balance } = balances.get(x.id)!
    if (isZeroMoney(balance)) continue
    const days = daysBetween(f.basis === 'due' ? x.dueDate : x.issueDate, f.at)
    const bucket = agingBucket(days, limits)
    const row = rows.get(x.partyId) ?? { partyId: x.partyId, partyCode, partyName, buckets: labels.map(() => ZERO), total: ZERO }
    row.buckets[bucket] = addMoney(row.buckets[bucket]!, balance)
    row.total = addMoney(row.total, balance)
    rows.set(x.partyId, row)
    out.push({ id: x.id, partyId: x.partyId, typeCode, number: x.number, issueDate: x.issueDate, dueDate: x.dueDate, days, bucket, balance })
  }
  const list = [...rows.values()].sort((p, q) => p.partyName.localeCompare(q.partyName, 'es'))
  return {
    at: f.at, basis: f.basis, labels, rows: list, totals: labels.map((_, i) => addMoney(...list.map((r) => r.buckets[i]!))),
    total: addMoney(...list.map((r) => r.total)), documents: out.sort((p, q) => q.days - p.days),
  }
}

// What moved the debt, in order; a late void shows as the opposite movement on its day.
function events(ctx: Ctx, partyId: string, to: string): Omit<SupplierStatementLine, 'balance'>[] {
  const out: Omit<SupplierStatementLine, 'balance'>[] = []
  const push = (x: { date: string; status: string; reversedOn: string | null }, line: Omit<SupplierStatementLine, 'balance' | 'date'>) => {
    if (x.date > to || (x.status !== 'open' && !x.reversedOn)) return
    out.push({ ...line, date: x.date })
    if (x.reversedOn && x.reversedOn <= to) {
      out.push({ ...line, date: x.reversedOn, detail: `Anulación: ${line.detail}`, charge: line.payment, payment: line.charge })
    }
  }
  for (const { doc: x, typeCode } of documents(ctx, to, partyId)) {
    if (x.isNote && !x.appliesToId) continue
    const up = x.effect === 'increase'
    push({ ...x, date: x.receivedDate }, {
      kind: x.isNote ? 'note' : 'document', id: x.id, reference: `${typeCode} ${x.number}`, detail: x.notes ?? (x.isOpening ? 'Saldo inicial' : ''),
      charge: up ? x.total : ZERO, payment: up ? ZERO : x.total,
    })
  }
  for (const p of paymentLines(ctx).filter((x) => x.partyId === partyId)) {
    push(p, { kind: 'payment', id: p.id, reference: p.reference, detail: p.reason ?? 'Abono', charge: ZERO, payment: p.amount })
  }
  return out.sort((a, b2) => a.date.localeCompare(b2.date) || compareMoney(b2.charge, a.charge))
}

export function supplierStatement(ctx: Ctx, partyId: string, from: string, to: string): SupplierStatement {
  const supplier = supplierRow(ctx, partyId)
  const all = events(ctx, partyId, to)
  const net = (list: typeof all) => subMoney(addMoney(...list.map((x) => x.charge)), addMoney(...list.map((x) => x.payment)))
  const opening = net(all.filter((x) => x.date < from))
  let balance = opening
  const rows = all.filter((x) => x.date >= from).map((x) => {
    balance = subMoney(addMoney(balance, x.charge), x.payment)
    return { ...x, balance }
  })
  return {
    partyId, partyCode: supplier.code, partyName: supplier.name, opening, rows,
    totalCharges: addMoney(...rows.map((x) => x.charge)), totalPayments: addMoney(...rows.map((x) => x.payment)), closing: balance,
  }
}

// What has to be paid, by week ending on Friday (legacy "Programación de pagos").
export function paymentSchedule(ctx: Ctx, today: string, to?: string, partyId?: string): ScheduleWeek[] {
  const weeks = new Map<string, ScheduleWeek>()
  for (const x of listDocuments(ctx, { view: 'open', dueTo: to, partyId }, today)) {
    if (compareMoney(x.balance, 0) <= 0) continue
    const overdue = x.dueDate < today
    const key = overdue ? 'overdue' : nextFriday(x.dueDate)
    const week = weeks.get(key) ?? { weekEnding: overdue ? today : key, overdue, total: ZERO, documents: [] }
    week.documents.push(x)
    week.total = addMoney(week.total, x.balance)
    weeks.set(key, week)
  }
  for (const w of weeks.values()) w.documents.sort((p, q) => p.dueDate.localeCompare(q.dueDate) || p.partyName.localeCompare(q.partyName, 'es'))
  return [...weeks.values()].sort((p, q) => Number(q.overdue) - Number(p.overdue) || p.weekEnding.localeCompare(q.weekEnding))
}

// Supplier balances next to the ledger, by payable account (parity check of the module).
export function controlReport(ctx: Ctx, at: string): ApControl {
  const names = accountNames(ctx)
  const docs = documents(ctx, at).map((r) => r.doc)
  const balances = balancesAt(ctx, docs, at)
  const owed = new Map<string, Money>()
  const batches = new Map(ctx.db.select().from(b).where(eq(b.empresaId, ctx.empresaId)).all().map((x) => [x.id, x]))
  let unposted = ZERO
  for (const x of docs) {
    const { balance } = balances.get(x.id)!
    const accountId = x.payableAccountId ?? payableAccountOf(ctx, x.partyId) ?? ''
    if (!isZeroMoney(balance)) owed.set(accountId, addMoney(owed.get(accountId) ?? 0, balance))
    const batch = x.provisionId && batches.get(x.provisionId)
    const applied = !x.isNote || x.appliesToId
    if (applied && !x.isOpening && countsAt({ ...x, date: x.receivedDate }, at) && !(batch && countsAt(batch, at))) {
      unposted = x.effect === 'increase' ? addMoney(unposted, x.total) : subMoney(unposted, x.total)
    }
  }
  const accounts = [...owed.keys()].filter(Boolean)
  const ledger = ledgerOf(ctx).balances(accounts, at)
  return {
    unposted,
    rows: [...owed].map(([accountId, amount]) => {
      const inLedger = accountId ? subMoney(0, ledger.get(accountId)!) : ZERO
      const n = names.get(accountId) ?? { code: '', name: 'Proveedores sin cuenta contable' }
      return { accountId, accountCode: n.code, accountName: n.name, documents: amount, ledger: inLedger, difference: subMoney(inLedger, amount) }
    }).sort((p, q) => p.accountCode.localeCompare(q.accountCode)),
  }
}
