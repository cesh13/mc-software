import { and, eq } from 'drizzle-orm'
import { isZeroMoney, lastDayOfPeriod, periodLabel, reconcileTotals, REOPEN_REASON_MIN, ZERO, type Reconciliation, type ReconciliationRow, type reconciliationInput } from '@accounting/shared'
import { auditIn, inTx, newId, nowIso, RuleError, type Ctx } from '@accounting/shared/server'
import type { z } from 'zod'
import { bnkReconciliationItems as ri, bnkReconciliations as r } from '../schema.js'
import { bankAccounts } from './catalogs.js'
import { balanceOf, legsUntil } from './legs.js'

type Input = z.output<typeof reconciliationInput>
type Row = typeof r.$inferSelect

const find = (ctx: Ctx, accountId: string, period: string): Row | undefined => ctx.db.select().from(r)
  .where(and(eq(r.empresaId, ctx.empresaId), eq(r.accountId, accountId), eq(r.period, period))).get()

// Month in which the bank showed each document of the account.
const marksOf = (ctx: Ctx, accountId: string) => new Map(ctx.db.select({ id: ri.documentId, period: r.period })
  .from(ri).innerJoin(r, eq(r.id, ri.reconciliationId)).where(eq(ri.accountId, accountId)).all().map((x) => [x.id, x.period]))

// Always calculated from the documents, so a past month reads the same today.
export function getReconciliation(ctx: Ctx, accountId: string, period: string): Reconciliation {
  const account = bankAccounts.row(ctx, accountId)
  const at = lastDayOfPeriod(period)
  const legs = legsUntil(ctx, at, accountId)
  const marks = marksOf(ctx, accountId)
  const rows: ReconciliationRow[] = legs
    // One voided within the period never reached the bank: both sides cancel.
    .filter((l) => !l.reversal && !(l.reversedOn && l.reversedOn <= at))
    .filter((l) => (marks.get(l.documentId) ?? period) >= period)
    .map((l) => ({
      documentId: l.documentId, date: l.date, typeCode: l.typeCode, number: l.number, payeeName: l.payeeName,
      concept: l.concept, direction: l.direction, amount: l.amount, marked: marks.get(l.documentId) === period,
    }))
  const saved = find(ctx, accountId, period)
  const statementBalance = saved?.statementBalance ?? ZERO
  const bookBalance = balanceOf(account, legs, at)
  return {
    accountId, period, status: saved?.status ?? 'new', statementBalance, bookBalance, rows,
    preparedBy: saved?.preparedBy ?? null, reviewedBy: saved?.reviewedBy ?? null, approvedBy: saved?.approvedBy ?? null,
    closedAt: saved?.closedAt ?? null, ...reconcileTotals(bookBalance, statementBalance, rows),
  }
}

export function saveReconciliation(ctx: Ctx, input: Input): void {
  inTx(ctx, (tx) => {
    const current = getReconciliation(tx, input.accountId, input.period)
    if (current.status === 'closed') throw closed(input.period)
    const marks = marksOf(tx, input.accountId)
    const available = new Set(current.rows.map((x) => x.documentId))
    const ids = [...new Set(input.documentIds)]
    for (const id of ids) {
      if (!available.has(id)) throw new RuleError('Uno de los movimientos marcados no pertenece a esta cuenta y mes. Actualice la pantalla.', 409, 'document_not_available')
      if ((marks.get(id) ?? input.period) !== input.period) {
        throw new RuleError(`Un movimiento marcado ya fue conciliado en ${periodLabel(marks.get(id)!)}.`, 409, 'already_reconciled')
      }
    }
    const now = nowIso()
    const head = {
      statementBalance: input.statementBalance, preparedBy: input.preparedBy ?? null, reviewedBy: input.reviewedBy ?? null,
      approvedBy: input.approvedBy ?? null, updatedAt: now,
    }
    const saved = find(tx, input.accountId, input.period)
    const id = saved?.id ?? newId()
    if (saved) tx.db.update(r).set(head).where(eq(r.id, id)).run()
    else {
      tx.db.insert(r).values({ ...head, id, empresaId: tx.empresaId, accountId: input.accountId, period: input.period, status: 'open', createdAt: now }).run()
    }
    tx.db.delete(ri).where(eq(ri.reconciliationId, id)).run()
    for (const documentId of ids) {
      tx.db.insert(ri).values({ id: newId(), reconciliationId: id, accountId: input.accountId, documentId }).run()
    }
    auditIn(tx, saved ? 'modificar' : 'crear', 'conciliacion', id, { period: input.period, statementBalance: input.statementBalance, marked: ids.length })
  })
}

const closed = (period: string) => new RuleError(`La conciliación de ${periodLabel(period)} está cerrada.`, 409, 'reconciliation_closed')

function saved(ctx: Ctx, accountId: string, period: string): Row {
  bankAccounts.row(ctx, accountId)
  const row = find(ctx, accountId, period)
  if (!row) throw new RuleError('Guarde la conciliación primero.', 409, 'reconciliation_not_saved')
  return row
}

export function closeReconciliation(ctx: Ctx, accountId: string, period: string): void {
  inTx(ctx, (tx) => {
    const row = saved(tx, accountId, period)
    if (row.status === 'closed') throw closed(period)
    const { difference } = getReconciliation(tx, accountId, period)
    if (!isZeroMoney(difference)) {
      throw new RuleError(`La conciliación tiene una diferencia de ${difference}: debe quedar en cero para cerrarla.`, 409, 'reconciliation_difference')
    }
    tx.db.update(r).set({ status: 'closed', closedAt: nowIso(), closedBy: tx.userId, updatedAt: nowIso() }).where(eq(r.id, row.id)).run()
    auditIn(tx, 'cerrar', 'conciliacion', row.id, { period })
  })
}

export function reopenReconciliation(ctx: Ctx, accountId: string, period: string, reason: string): void {
  if (reason.trim().length < REOPEN_REASON_MIN) {
    throw new RuleError(`Indique el motivo para reabrir la conciliación (al menos ${REOPEN_REASON_MIN} caracteres).`, 400, 'reopen_reason_required')
  }
  inTx(ctx, (tx) => {
    const row = saved(tx, accountId, period)
    if (row.status !== 'closed') throw new RuleError('La conciliación no está cerrada.', 409, 'reconciliation_open')
    tx.db.update(r).set({ status: 'open', closedAt: null, closedBy: null, updatedAt: nowIso() }).where(eq(r.id, row.id)).run()
    auditIn(tx, 'reabrir', 'conciliacion', row.id, { period, reason })
  })
}
