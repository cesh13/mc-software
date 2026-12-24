import { eq } from 'drizzle-orm'
import { periodLabel, type FaAsset } from '@accounting/shared'
import { nowIso, RuleError } from '@accounting/shared/server'
import { faAssets as a } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { assetRow, getAsset } from './assets-read.js'
import { postedByAsset } from './progress.js'

// Until disposals exist (MS-46, P25) a retired asset only stops depreciating and
// leaves the reports from that date. It posts nothing: the accountant's entry is manual.
export function retireAsset(ctx: Ctx, id: string, input: { date: string; reason: string }): FaAsset {
  inTx(ctx, (tx) => {
    const row = assetRow(tx, id)
    if (!row.isActive) throw new RuleError('El activo ya está retirado.', 409, 'already_retired')
    if (input.date < row.acquisitionDate) throw new RuleError('La fecha de retiro es anterior a la compra.', 400, 'date_invalid')
    const last = postedByAsset(tx).get(id)?.last
    if (last && input.date.slice(0, 7) < last) {
      throw new RuleError(`El activo ya se depreció hasta ${periodLabel(last)}: la fecha de retiro no puede ser anterior a ese mes.`, 409, 'date_before_last_run')
    }
    tx.db.update(a).set({ isActive: false, retiredOn: input.date, retiredReason: input.reason, updatedAt: nowIso() }).where(eq(a.id, id)).run()
    auditIn(tx, 'retirar', 'activo', id, input)
  })
  return getAsset(ctx, id)
}

export function reactivateAsset(ctx: Ctx, id: string): FaAsset {
  inTx(ctx, (tx) => {
    const row = assetRow(tx, id)
    if (row.isActive) throw new RuleError('El activo ya está vigente.', 409, 'already_active')
    tx.db.update(a).set({ isActive: true, retiredOn: null, retiredReason: null, updatedAt: nowIso() }).where(eq(a.id, id)).run()
    auditIn(tx, 'reactivar', 'activo', id, { retiredOn: row.retiredOn, reason: row.retiredReason })
  })
  return getAsset(ctx, id)
}
