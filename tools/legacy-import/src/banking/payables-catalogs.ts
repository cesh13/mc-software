import type { ApEffect } from '@accounting/shared'
import { int, str } from '../contac/source.js'
import { idsByCode } from '../inventory/catalogs.js'
import { add, note } from '../inventory/types.js'
import { insert, stamps, upper, type BankCtx } from './context.js'

export type DocumentType = { id: string; code: string; effect: ApEffect }

// COMPROB → ap_document_types. A type already here is reused as it is.
export function importDocumentTypes(ctx: BankCtx): (code: string) => DocumentType {
  const known = new Map((ctx.db.prepare('SELECT id, code, effect FROM ap_document_types WHERE empresa_id = ?')
    .all(ctx.empresaId) as DocumentType[]).map((t) => [t.code, t]))
  const create = (code: string, name: string, effect: ApEffect, dteType: string | null, active: boolean): DocumentType => {
    const id = insert(ctx, 'ap_document_types', {
      empresa_id: ctx.empresaId, code, name, effect, is_note: effect === 'decrease', dte_type: dteType, is_active: active, ...stamps(ctx),
    })
    add(ctx.report, 'ap_document_types')
    const type = { id, code, effect }
    known.set(code, type)
    return type
  }
  for (const r of ctx.src.rows('COMPROB')) {
    const code = upper(r['codigo'])
    if (!code || known.has(code)) continue
    const decrease = int(r['operacion']) === 2
    create(code, str(r['nombre']) || code, decrease ? 'decrease' : 'increase', decrease ? '05' : r['lccf'] === true ? '03' : null, true)
  }
  return (raw) => {
    const code = raw || '??'
    const found = known.get(code)
    if (found) return found
    note(ctx.report, 'comprobante_no_encontrado', raw || '(vacío)')
    return create(code, '(tipo no encontrado en el sistema anterior)', 'increase', null, false)
  }
}

// PROVEDOR.CTA and PLAZO → ap_supplier_terms. Returns each supplier's payable account by its legacy code.
export function importSupplierTerms(ctx: BankCtx): Map<string, string> {
  const out = new Map<string, string>()
  const existing = new Set((ctx.db.prepare('SELECT party_id FROM ap_supplier_terms WHERE empresa_id = ?')
    .all(ctx.empresaId) as { party_id: string }[]).map((r) => r.party_id))
  for (const r of ctx.src.rows('PROVEDOR')) {
    const code = upper(r['provedor'])
    if (!code) continue
    const account = upper(r['cta'])
    const accountId = ctx.accounts.get(account)
    if (account && !accountId) note(ctx.report, 'cuenta_proveedor_no_encontrada', `${code}: ${account}`)
    if (accountId) out.set(code, accountId)
    const partyId = ctx.suppliers.get(code)
    const days = Math.min(999, Math.max(0, int(r['plazo']) ?? 0))
    if (!partyId || existing.has(partyId) || (!accountId && !days)) continue
    insert(ctx, 'ap_supplier_terms', { empresa_id: ctx.empresaId, party_id: partyId, account_id: accountId ?? null, credit_days: days, ...stamps(ctx) })
    existing.add(partyId)
    add(ctx.report, 'ap_supplier_terms')
  }
  return out
}

// Suppliers of PROVEDOR by the legacy reference the parties importer left.
export function supplierIds(ctx: Pick<BankCtx, 'db' | 'empresaId'>): Map<string, string> {
  const out = new Map<string, string>()
  const rows = ctx.db.prepare('SELECT id, legacy_refs FROM pty_parties WHERE empresa_id = ? AND legacy_refs IS NOT NULL')
    .all(ctx.empresaId) as { id: string; legacy_refs: string }[]
  for (const r of rows) {
    for (const ref of JSON.parse(r.legacy_refs) as { table: string; key: string }[]) {
      if (ref.table === 'CONTAC.PROVEDOR') out.set(ref.key.trim().toUpperCase(), r.id)
    }
  }
  return out
}

export const ledgerCatalogs = (ctx: Pick<BankCtx, 'db' | 'empresaId'>) => ({
  accounts: idsByCode(ctx, 'coa_accounts'), entryTypes: idsByCode(ctx, 'gl_entry_types'), costCenters: idsByCode(ctx, 'gl_cost_centers'),
})
