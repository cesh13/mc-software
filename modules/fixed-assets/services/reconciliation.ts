import { and, eq, lte } from 'drizzle-orm'
import { Decimal } from 'decimal.js'
import { lastDayOfPeriod, subMoney, toMoney, type FaReconciliation, type FaReconciliationRow } from '@accounting/shared'
import { faAssets as a, faDepreciationLines as l, faDepreciationRuns as r } from '../schema.js'
import type { Ctx } from '../lib/context.js'
import { accountsById } from './common.js'
import { ledgerOf } from './posting.js'
import { ownedAt } from './reports.js'

type Kind = FaReconciliationRow['kind']

// Module versus ledger, per account, at a date: cost of the assets against the asset
// accounts and accumulated depreciation against theirs (credit side shown positive).
// Lines count on the account they were posted to, even if the asset changed it later.
export function reconciliation(ctx: Ctx, at: string): FaReconciliation {
  const sums = new Map<string, Decimal>()
  const missing: Record<Kind, { count: number; amount: Decimal }> = {
    activo: { count: 0, amount: new Decimal(0) }, depreciacion: { count: 0, amount: new Decimal(0) },
  }
  const add = (kind: Kind, accountId: string | null, amount: string) => {
    if (new Decimal(amount).isZero()) return
    if (!accountId) {
      missing[kind].count++
      missing[kind].amount = missing[kind].amount.plus(amount)
      return
    }
    const key = `${kind}|${accountId}`
    sums.set(key, (sums.get(key) ?? new Decimal(0)).plus(amount))
  }
  const owned = ctx.db.select().from(a).where(eq(a.empresaId, ctx.empresaId)).all().filter((x) => ownedAt(x, at))
  const ids = new Set(owned.map((x) => x.id))
  for (const x of owned) {
    add('activo', x.assetAccountId, x.acquisitionCost)
    if (x.openingPeriod && lastDayOfPeriod(x.openingPeriod) <= at) add('depreciacion', x.accumAccountId, x.openingAccumulated)
  }
  const lines = ctx.db.select({ assetId: l.assetId, accountId: l.accumAccountId, amount: l.amount })
    .from(l).innerJoin(r, eq(r.id, l.runId))
    .where(and(eq(r.empresaId, ctx.empresaId), eq(r.status, 'vigente'), lte(r.date, at))).all()
  for (const x of lines) if (ids.has(x.assetId)) add('depreciacion', x.accountId, x.amount)

  const accounts = accountsById(ctx)
  const keys = [...sums.keys()].map((k) => k.split('|') as [Kind, string])
  const balances = ledgerOf(ctx).balances([...new Set(keys.map(([, id]) => id))], at)
  const rows = keys.map(([kind, accountId]): FaReconciliationRow => {
    const acc = accounts.get(accountId)
    const balance = new Decimal(balances.get(accountId) ?? 0)
    const module = toMoney(sums.get(`${kind}|${accountId}`)!)
    const ledger = toMoney(kind === 'activo' ? balance : balance.neg())
    return { accountId, accountCode: acc?.code ?? '', accountName: acc?.name ?? '', kind, module, ledger, difference: subMoney(module, ledger) }
  })
  rows.sort((x, y) => (x.kind === y.kind ? (x.accountCode < y.accountCode ? -1 : 1) : x.kind === 'activo' ? -1 : 1))
  return {
    at, rows,
    withoutAccount: (['activo', 'depreciacion'] as const).filter((k) => missing[k].count > 0)
      .map((k) => ({ kind: k, count: missing[k].count, amount: toMoney(missing[k].amount) })),
  }
}
