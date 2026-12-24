import { Decimal } from 'decimal.js'
import { and, eq } from 'drizzle-orm'
import { FA_NAMESPACE, toMoney, ZERO, type FaPostMode, type FaPreview, type PostLine } from '@accounting/shared'
import type { LedgerPosting } from '@accounting/shared/server'
import { glEntryTypesRef as t } from '../refs.js'
import { settingsOf, type Ctx } from '../lib/context.js'
import { accountsById } from './common.js'
import { monthText } from './run-plan.js'

export const SOURCE = 'activo_fijo' as const
export const ledgerOf = (ctx: Ctx) => ctx.services.require<LedgerPosting>('ledger', ctx)

// Debit to expense (with cost center), credit to accumulated depreciation (without).
// The center only travels when the account uses it: the ledger refuses it otherwise.
export function entryLines(ctx: Ctx, plan: FaPreview, mode: FaPostMode): PostLine[] {
  const accounts = accountsById(ctx)
  const centerOf = (x: FaPreview['lines'][number]) => (accounts.get(x.expenseAccountId!)?.requiresCostCenter ? x.costCenterId : null)
  if (mode === 'por_activo') {
    return plan.lines.flatMap((x) => {
      const detail = `DEPRECIACION DE ACTIVOS ${x.assetCode} ${monthText(plan.period)}`
      return [
        { accountId: x.expenseAccountId!, debit: x.amount, credit: ZERO, costCenterId: centerOf(x), detail },
        { accountId: x.accumAccountId!, debit: ZERO, credit: x.amount, detail },
      ]
    })
  }
  const debits = new Map<string, { accountId: string; costCenterId: string | null; amount: Decimal }>()
  const credits = new Map<string, Decimal>()
  for (const x of plan.lines) {
    const costCenterId = centerOf(x)
    const key = `${x.expenseAccountId}|${costCenterId ?? ''}`
    const d = debits.get(key) ?? { accountId: x.expenseAccountId!, costCenterId, amount: new Decimal(0) }
    debits.set(key, { ...d, amount: d.amount.plus(x.amount) })
    credits.set(x.accumAccountId!, (credits.get(x.accumAccountId!) ?? new Decimal(0)).plus(x.amount))
  }
  const codeOf = (id: string) => accounts.get(id)?.code ?? ''
  const byCode = (a: string, b: string) => (codeOf(a) < codeOf(b) ? -1 : 1)
  return [
    ...[...debits.values()].sort((a, b) => byCode(a.accountId, b.accountId))
      .map((d) => ({ accountId: d.accountId, costCenterId: d.costCenterId, debit: toMoney(d.amount), credit: ZERO, detail: plan.concept })),
    ...[...credits].sort((a, b) => byCode(a[0], b[0]))
      .map(([accountId, v]) => ({ accountId, debit: ZERO, credit: toMoney(v), detail: plan.concept })),
  ]
}

// Posts the entry of a run and returns what the run keeps to show it.
export function postRun(ctx: Ctx, runId: string, plan: FaPreview): { entryId: string; entryLabel: string } {
  const settings = settingsOf(ctx)
  const entryTypeId = settings.get<string>(FA_NAMESPACE, 'entryTypeId')
  const ref = ledgerOf(ctx).post({
    source: SOURCE, sourceRef: runId, entryTypeId, date: plan.date, concept: plan.concept,
    lines: entryLines(ctx, plan, settings.get<FaPostMode>(FA_NAMESPACE, 'postMode')),
  })
  const type = ctx.db.select({ code: t.code }).from(t).where(and(eq(t.id, ref.entryTypeId), eq(t.empresaId, ctx.empresaId))).get()
  return { entryId: ref.entryId, entryLabel: `${type?.code ?? ''} ${ref.number}`.trim() }
}
