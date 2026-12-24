import { UNDATED } from '@accounting/shared'
import { insert, type BankCtx } from './context.js'
import type { Votes } from './cost-lines.js'

const LABELS: Record<string, string> = {
  entryTypeId: 'tipo de partida', payableAccountId: 'cuenta de proveedores', vatAccountId: 'cuenta de IVA crédito fiscal',
  vatWithheldAccountId: 'cuenta de IVA retenido', vatPerceivedAccountId: 'cuenta de IVA percibido', incomeTaxAccountId: 'cuenta de renta retenida',
}
// The account of one supplier is not the account of suppliers, however often it is used:
// only the one most suppliers share is. Where each has its own, there is none to propose.
function sharedPayable(payableOf: Map<string, string>): Map<string, number> {
  const uses = new Map<string, number>()
  for (const id of payableOf.values()) uses.set(id, (uses.get(id) ?? 0) + 1)
  return new Map([...uses].filter(([, n]) => n * 2 > payableOf.size))
}

// Fills the settings nobody has chosen with what the legacy used most often.
export function proposeSettings(ctx: BankCtx, votes: Votes, payableOf: Map<string, string>): void {
  const chosen = ctx.db.prepare("SELECT value FROM core_empresa_settings WHERE empresa_id = ? AND namespace = 'ap' AND key = ?")
  for (const [key, label] of Object.entries(LABELS)) {
    const own = key === 'payableAccountId' && payableOf.size ? sharedPayable(payableOf) : votes.get(key)
    const best = [...(own ?? [])].sort((a, b) => b[1] - a[1])[0]
    if (!best || chosen.get(ctx.empresaId, key)) continue
    insert(ctx, 'core_empresa_settings', {
      empresa_id: ctx.empresaId, namespace: 'ap', key, value: JSON.stringify(best[0]), valid_from: UNDATED, updated_by: ctx.userId, updated_at: ctx.now,
    })
    const table = key === 'entryTypeId' ? 'gl_entry_types' : 'coa_accounts'
    const code = (ctx.db.prepare(`SELECT code FROM ${table} WHERE id = ?`).get(best[0]) as { code: string }).code
    ctx.report.settings.push(`${label}: ${code}`)
  }
}
