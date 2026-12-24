import { and, desc, eq, inArray } from 'drizzle-orm'
import { addMoney, type provisionInput, type PostLine, type ProvisionBatch } from '@accounting/shared'
import { auditIn, inTx, newId, nextNumber, notFound, nowIso, periodsOf, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { apDocuments as d, apProvisions as b, apStockLines as s } from '../schema.js'
import { docRow, fail, ledgerOf, requirePayableAccount, reversalDate, setting, SOURCE, type DocRow } from './common.js'
import { documentEntry } from './entry-lines.js'
import { liveMovements } from './balances.js'

// Posts the documents in one entry (contract `ledger`, source 'cxp', sourceRef = the batch).
export function postBatch(ctx: Ctx, docs: DocRow[], date: string, concept: string): string {
  const entryTypeId = setting<string | null>(ctx, 'entryTypeId')
  if (!entryTypeId) throw fail('Falta elegir el tipo de partida de la provisión (Cuentas por pagar › Configuración).', 409, 'entry_type_missing')
  periodsOf(ctx).assertOpen(date, ['ap', 'gl'])
  const lines: PostLine[] = []
  for (const doc of docs) {
    if (doc.receivedDate > date) throw fail(`El comprobante ${doc.number} se recibió después de la fecha de la partida.`, 409, 'date_before_document')
    lines.push(...documentEntry(ctx, doc, true))
  }
  const id = newId()
  const now = nowIso()
  const number = nextNumber(ctx, 'ap_provision', 'all')
  const text = (concept || (docs.length === 1 ? lines[0]!.detail! : `Provisión de compras ${number}`)).slice(0, 120)
  const entry = ledgerOf(ctx).post({ source: SOURCE, sourceRef: id, entryTypeId, date, concept: text, lines })
  ctx.db.insert(b).values({
    id, empresaId: ctx.empresaId, number, date, concept: text, glEntryId: entry.entryId, status: 'open',
    createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  for (const doc of docs) {
    ctx.db.update(d).set({ provisionId: id, payableAccountId: requirePayableAccount(ctx, doc), updatedAt: now }).where(eq(d.id, doc.id)).run()
  }
  auditIn(ctx, 'crear', 'provision', id, { number, date, documents: docs.length })
  return id
}

export function createProvision(ctx: Ctx, input: z.output<typeof provisionInput>): string[] {
  return inTx(ctx, (tx) => {
    const docs = [...new Set(input.documentIds)].map((id) => docRow(tx, id))
    for (const x of docs) {
      if (x.status !== 'open') throw fail(`El comprobante ${x.number} está anulado.`, 409, 'document_voided')
      if (x.provisionId || x.isOpening) throw fail(`El comprobante ${x.number} ya está en contabilidad.`, 409, 'already_posted')
    }
    const each = (input.mode ?? setting<string>(tx, 'provisionMode')) === 'documento'
    return (each ? docs.map((x) => [x]) : [docs]).map((group) => postBatch(tx, group, input.date, input.concept))
  })
}

export function batchRow(ctx: Ctx, id: string) {
  const row = ctx.db.select().from(b).where(and(eq(b.id, id), eq(b.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('La provisión')
  return row
}

// Undoes the entry of a batch and leaves its documents ready to be posted again.
export function voidBatch(ctx: Ctx, id: string, reason: string, reversedOn: string | null): void {
  const batch = batchRow(ctx, id)
  if (batch.status !== 'open') throw fail('La provisión ya está anulada.', 409, 'provision_voided')
  if (batch.legacyKey && !ledgerOf(ctx).find({ source: SOURCE, sourceRef: id })) {
    throw fail('La partida de esta provisión se comparte en el sistema anterior: corríjala en Contabilidad.', 409, 'entry_shared')
  }
  ledgerOf(ctx).void({ source: SOURCE, sourceRef: id }, { date: reversedOn ?? batch.date, reason })
  const now = nowIso()
  for (const x of ctx.db.select().from(d).where(eq(d.provisionId, id)).all()) {
    const keep = liveMovements(ctx, x.id).payments > 0
    ctx.db.update(d).set({ provisionId: null, payableAccountId: keep ? x.payableAccountId : null, updatedAt: now }).where(eq(d.id, x.id)).run()
  }
  ctx.db.update(b).set({ status: 'voided', voidReason: reason, voidedAt: now, voidedBy: ctx.userId, reversedOn, updatedAt: now })
    .where(eq(b.id, id)).run()
  auditIn(ctx, 'anular', 'provision', id, { reason, reversedOn })
}

export function voidProvision(ctx: Ctx, id: string, reason: string, date?: string | null): void {
  inTx(ctx, (tx) => {
    const batch = batchRow(tx, id)
    const docs = tx.db.select({ id: d.id }).from(d).where(eq(d.provisionId, id)).all().map((x) => x.id)
    if (docs.length && tx.db.select({ id: s.id }).from(s).where(inArray(s.documentId, docs)).get()) {
      throw fail('Esta partida es de una compra que ingresó mercadería: anule el comprobante.', 409, 'provision_with_stock')
    }
    voidBatch(tx, id, reason, reversalDate(tx, { date: batch.date, glDate: batch.date }, date))
  })
}

export function listProvisions(ctx: Ctx): ProvisionBatch[] {
  const docs = ctx.db.select({ batch: d.provisionId, total: d.total, effect: d.effect }).from(d).where(eq(d.empresaId, ctx.empresaId)).all()
  return ctx.db.select().from(b).where(eq(b.empresaId, ctx.empresaId)).orderBy(desc(b.date), desc(b.number)).limit(500).all().map((x) => {
    const own = docs.filter((y) => y.batch === x.id)
    const entry = x.glEntryId ? ledgerOf(ctx).entry(x.glEntryId) : null
    return {
      id: x.id, number: x.number, date: x.date, concept: x.concept, documents: own.length,
      total: addMoney(...own.map((y) => (y.effect === 'increase' ? y.total : `-${y.total}`))),
      status: x.status === 'open' ? 'posted' as const : 'voided' as const,
      entry: entry && { entryId: entry.entryId, number: entry.number, period: entry.period },
    }
  })
}
