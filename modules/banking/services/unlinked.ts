import { and, eq, inArray } from 'drizzle-orm'
import { isZeroMoney, ZERO, type linkDocumentInput, type UnlinkedLine } from '@accounting/shared'
import { auditIn, inTx, newId, nowIso, periodsOf, RuleError, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { bnkDocuments as d } from '../schema.js'
import { bankAccounts, transactionTypes } from './catalogs.js'
import { ledgerOf, numberKey, SOURCE } from './common.js'
import { takeNumber } from './document-number.js'

// Ledger lines on a bank's account that no bank document explains: entries made
// directly in accounting or by another module (legacy "Contabilidad no ligada").
export function unlinkedLines(ctx: Ctx, accountId: string, from: string, to: string): UnlinkedLine[] {
  const account = bankAccounts.row(ctx, accountId)
  // Accounts that share the ledger account explain each other's lines.
  const siblings = bankAccounts.rows(ctx).filter((a) => a.glAccountId === account.glAccountId).map((a) => a.id)
  const lines = ledgerOf(ctx).movements([account.glAccountId], from > account.openingDate ? from : nextDay(account.openingDate), to)
  const docs = ctx.db.select({ entryId: d.glEntryId, owns: d.ownsEntry, lineId: d.glLineId, a: d.accountId, b: d.destAccountId })
    .from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.status, 'issued'), inArray(d.origin, ['enlazado', 'importado']))).all()
  const linked = new Set(docs.map((x) => x.lineId).filter(Boolean))
  const entries = new Set(docs.filter((x) => !x.lineId && (siblings.includes(x.a) || (x.b && siblings.includes(x.b)))).map((x) => x.entryId))
  // An imported movement explains its own line only: the legacy entry may have more.
  const partial = new Set(docs.filter((x) => x.owns && x.lineId).map((x) => x.entryId))
  return lines.filter((l) => l.source !== SOURCE || partial.has(l.entryId)).filter((l) => !linked.has(l.lineId) && !entries.has(l.entryId)).map((l) => ({
    lineId: l.lineId, entryId: l.entryId, date: l.date, period: l.period, entryTypeCode: l.entryTypeCode, number: l.number,
    concept: l.concept, detail: l.detail, source: l.source, in: l.debit, out: l.credit,
  }))
}

const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

// Records a bank document for one of those lines without posting anything.
export function linkDocument(ctx: Ctx, input: z.output<typeof linkDocumentInput>): string {
  return inTx(ctx, (tx) => {
    const account = bankAccounts.row(tx, input.accountId)
    const type = transactionTypes.get(tx, input.typeId)
    const line = unlinkedLines(tx, account.id, '0001-01-01', '9999-12-31').find((l) => l.lineId === input.lineId)
    if (!line) throw new RuleError('Esa línea ya tiene documento o no es de esta cuenta.', 409, 'line_not_available')
    const direction = isZeroMoney(line.in) ? 'out' : 'in'
    if (type.direction !== direction) {
      throw new RuleError(`La línea es de ${direction === 'in' ? 'entrada' : 'salida'}: elija una operación de ese sentido.`, 400, 'direction_invalid')
    }
    periodsOf(tx).assertOpen(line.date, ['banking'])
    const period = line.date.slice(0, 7)
    const number = takeNumber(tx, { accountId: account.id, typeId: type.id, kind: type.kind, period }, input.number)
    const id = newId()
    const now = nowIso()
    tx.db.insert(d).values({
      id, empresaId: tx.empresaId, accountId: account.id, typeId: type.id, kind: type.kind, direction, number,
      numberKey: numberKey(number), date: line.date, period, amount: direction === 'in' ? line.in : line.out, liofAmount: ZERO,
      payeeName: input.payeeName ?? null, concept: line.detail || line.concept, status: 'issued', origin: 'enlazado',
      glEntryId: line.entryId, ownsEntry: false, glLineId: line.lineId, createdBy: tx.userId, createdAt: now, updatedAt: now,
    }).run()
    auditIn(tx, 'enlazar', 'documento_bancario', id, { entry: line.number, lineId: line.lineId })
    return id
  })
}
