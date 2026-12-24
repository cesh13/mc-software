import { and, desc, eq } from 'drizzle-orm'
import { addMoney, compareMoney, type Quedan, type quedanInput } from '@accounting/shared'
import { auditIn, inTx, newId, nextNumber, notFound, nowIso, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { ptyPartiesRef as party } from '../refs.js'
import { apQuedanDocuments as qd, apQuedans as q } from '../schema.js'
import { fail, supplierRow } from './common.js'
import { summariesOf } from './documents-read.js'

export function createQuedan(ctx: Ctx, input: z.output<typeof quedanInput>): string {
  return inTx(ctx, (tx) => {
    supplierRow(tx, input.partyId)
    if (input.payOn < input.date) throw fail('La fecha de pago no puede ser anterior a la del quedan.', 400, 'pay_date_invalid')
    const ids = [...new Set(input.documentIds)]
    const docs = summariesOf(tx, ids)
    if (docs.length !== ids.length) throw notFound('Uno de los comprobantes')
    for (const x of docs) {
      if (x.partyId !== input.partyId) throw fail(`El comprobante ${x.number} es de otro proveedor.`, 409, 'other_supplier')
      if (x.quedanId) throw fail(`El comprobante ${x.number} ya está en el quedan ${x.quedanNumber}.`, 409, 'already_in_quedan')
      if (x.status !== 'open' || compareMoney(x.balance, 0) <= 0) throw fail(`El comprobante ${x.number} no tiene saldo.`, 409, 'no_balance')
    }
    const id = newId()
    const now = nowIso()
    const number = nextNumber(tx, 'ap_quedan', 'all')
    tx.db.insert(q).values({
      id, empresaId: tx.empresaId, number, partyId: input.partyId, date: input.date, payOn: input.payOn, notes: input.notes ?? null,
      status: 'open', createdBy: tx.userId, createdAt: now, updatedAt: now,
    }).run()
    for (const documentId of ids) tx.db.insert(qd).values({ id: newId(), quedanId: id, documentId }).run()
    auditIn(tx, 'crear', 'quedan', id, { number, documents: ids.length })
    return id
  })
}

export function voidQuedan(ctx: Ctx, id: string, reason: string): void {
  inTx(ctx, (tx) => {
    const row = getQuedan(tx, id)
    if (row.status !== 'open') throw fail('El quedan ya está anulado.', 409, 'quedan_voided')
    const now = nowIso()
    tx.db.update(q).set({ status: 'voided', voidReason: reason, voidedAt: now, voidedBy: tx.userId, updatedAt: now }).where(eq(q.id, id)).run()
    auditIn(tx, 'anular', 'quedan', id, { reason })
  })
}

function load(ctx: Ctx, id?: string): Quedan[] {
  const heads = ctx.db.select({ q, code: party.code, name: party.name }).from(q).innerJoin(party, eq(party.id, q.partyId))
    .where(and(eq(q.empresaId, ctx.empresaId), id ? eq(q.id, id) : undefined)).orderBy(desc(q.date), desc(q.number)).limit(500).all()
  const wanted = new Set(heads.map((h) => h.q.id))
  const links = ctx.db.select().from(qd).all().filter((l) => wanted.has(l.quedanId))
  const docs = new Map(summariesOf(ctx, [...new Set(links.map((l) => l.documentId))]).map((x) => [x.id, x]))
  return heads.map(({ q: h, code, name }) => {
    const own = links.filter((l) => l.quedanId === h.id).map((l) => docs.get(l.documentId)!)
    return {
      id: h.id, number: h.number, date: h.date, payOn: h.payOn, partyId: h.partyId, partyCode: code, partyName: name,
      notes: h.notes, status: h.status, total: addMoney(...own.map((x) => x.total)),
      documents: own.map((x) => ({ id: x.id, typeCode: x.typeCode, number: x.number, issueDate: x.issueDate, total: x.total, balance: x.balance })),
    }
  })
}

export const listQuedans = (ctx: Ctx) => load(ctx)
export function getQuedan(ctx: Ctx, id: string): Quedan {
  const row = load(ctx, id)[0]
  if (!row) throw notFound('El quedan')
  return row
}
