import { and, eq } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import { toMoney, type PayrollEntryPreview, type PostEntryRequest, type PostLine } from '@accounting/shared'
import { nowIso, RuleError, type LedgerPosting } from '@accounting/shared/server'
import { coaAccountsRef as acc, glCostCentersRef as cc } from '../refs.js'
import { payConceptAccounts as ca, payConcepts as c, payRunItems as i, payRunLines as l, payRuns as r } from '../schema.js'
import { auditIn, inTx, settingsOf, type Ctx } from '../lib/context.js'
import { runRow } from './run-store.js'

type Account = { id: string; code: string; name: string; requiresCostCenter: boolean }

// One entry per closed run, by account and cost center, never by employee. It
// balances by construction: gross - deductions = net.
function buildEntry(ctx: Ctx, id: string): { req: PostEntryRequest; accounts: Map<string, Account> } {
  const run = runRow(ctx, id)
  if (run.status !== 'cerrada') throw new RuleError('Cierre la planilla antes de generar la partida.', 409, 'run_not_closed')
  const settings = settingsOf(ctx)
  const entryTypeId = settings.get<string | null>('payroll', 'entryTypeId')
  const netAccountId = settings.get<string | null>('payroll', 'netAccountId')
  if (!entryTypeId || !netAccountId) {
    throw new RuleError('Falta elegir el tipo de partida o la cuenta del líquido a pagar (Planilla › Cuentas contables).', 409, 'posting_not_configured')
  }
  const accounts = new Map(ctx.db.select().from(acc).where(eq(acc.empresaId, ctx.empresaId)).all().map((a) => [a.id, a as Account]))
  const map = ctx.db.select().from(ca).where(eq(ca.empresaId, ctx.empresaId)).all()
  const missing = new Set<string>()
  const pick = (conceptId: string, name: string, center: string | null, side: 'debitAccountId' | 'creditAccountId') => {
    const own = map.find((m) => m.conceptId === conceptId && m.costCenterId === center && center !== null)?.[side]
    const account = own ?? map.find((m) => m.conceptId === conceptId && m.costCenterId === null)?.[side]
    if (!account) missing.add(`${name} (${side === 'debitAccountId' ? 'cargo' : 'abono'})`)
    return account ?? ''
  }
  const totals = new Map<string, { accountId: string; center: string | null; value: Decimal; debit: boolean }>()
  const add = (accountId: string, center: string | null, debit: boolean, amount: string) => {
    if (accountId && accounts.get(accountId)?.requiresCostCenter && !center) missing.add(`centro de costo para la cuenta ${accounts.get(accountId)!.code}`)
    const kept = accounts.get(accountId)?.requiresCostCenter ? center : null
    const key = [accountId, kept ?? '', debit].join('|')
    const row = totals.get(key) ?? { accountId, center: kept, value: new Decimal(0), debit }
    totals.set(key, { ...row, value: row.value.plus(amount) })
  }
  const items = ctx.db.select({ i, name: c.name, center: l.costCenterId }).from(i)
    .innerJoin(l, eq(l.id, i.lineId)).innerJoin(c, eq(c.id, i.conceptId)).where(eq(l.runId, id)).orderBy(i.sort).all()
  for (const { i: item, name, center } of items) {
    if (item.kind !== 'descuento') add(pick(item.conceptId, name, center, 'debitAccountId'), center, true, item.amount)
    if (item.kind !== 'ingreso') add(pick(item.conceptId, name, center, 'creditAccountId'), center, false, item.amount)
  }
  for (const line of ctx.db.select().from(l).where(eq(l.runId, id)).all()) add(netAccountId, line.costCenterId, false, line.net)
  if (missing.size) {
    throw new RuleError(`Faltan datos para la partida: ${[...missing].join(', ')}. Complételos en Planilla › Cuentas contables.`, 409, 'accounts_missing')
  }
  const lines: PostLine[] = [...totals.values()].filter((t) => !t.value.isZero()).sort((a, b) => Number(b.debit) - Number(a.debit))
    .map((t) => ({ accountId: t.accountId, costCenterId: t.center, debit: t.debit ? toMoney(t.value) : '0.00', credit: t.debit ? '0.00' : toMoney(t.value) }))
  // The liquidation label carries the employee's name: it stays out of the ledger.
  const concept = run.type === 'liquidacion' ? 'Planilla: liquidación de empleado' : `Planilla: ${run.label}`
  const date = run.type === 'planilla' ? run.dateTo : run.payDate
  return { req: { source: 'nomina', sourceRef: id, entryTypeId, date, concept, lines }, accounts }
}

export function previewEntry(ctx: Ctx, id: string): PayrollEntryPreview {
  const { req, accounts } = buildEntry(ctx, id)
  const centers = new Map(ctx.db.select().from(cc).where(eq(cc.empresaId, ctx.empresaId)).all().map((x) => [x.id, x.code]))
  const total = (side: 'debit' | 'credit') => toMoney(req.lines.reduce((a, x) => a.plus(x[side]), new Decimal(0)))
  return {
    date: req.date, concept: req.concept, totals: { debit: total('debit'), credit: total('credit') },
    lines: req.lines.map((x) => ({
      accountCode: accounts.get(x.accountId)!.code, accountName: accounts.get(x.accountId)!.name,
      costCenterCode: x.costCenterId ? centers.get(x.costCenterId) ?? null : null, debit: x.debit, credit: x.credit,
    })),
  }
}

export function postRun(ctx: Ctx, id: string): void {
  if (runRow(ctx, id).isPosted) throw new RuleError('La planilla ya tiene partida contable.', 409, 'already_posted')
  const { req } = buildEntry(ctx, id)
  inTx(ctx, (tx) => {
    const entry = tx.services.require<LedgerPosting>('ledger', tx).post(req)
    tx.db.update(r).set({ isPosted: true, updatedAt: nowIso() }).where(and(eq(r.id, id), eq(r.empresaId, tx.empresaId))).run()
    auditIn(tx, 'contabilizar', 'planilla', id, { entry: entry.number, period: entry.period })
  })
}
