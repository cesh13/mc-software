import { type BnkAccountKind, type BnkDirection, type BnkTypeKind } from '@accounting/shared'
import { int, str, type Row } from '../contac/source.js'
import { idsByCode } from '../inventory/catalogs.js'
import { add, note } from '../inventory/types.js'
import { amount, insert, iso, stamps, upper, type BankCtx } from './context.js'

const ACCOUNT_KINDS: Record<number, BnkAccountKind> = { 1: 'caja', 2: 'corriente', 3: 'ahorros', 4: 'plazo', 5: 'otra' }

export type BankAccountInfo = { id: string; number: string; glAccountId: string; openingDate: string; openingBalance: string }
export type TypeInfo = { id: string; kind: BnkTypeKind; direction: BnkDirection }

function importBanks(ctx: BankCtx): (code: string) => string {
  const banks = idsByCode(ctx, 'bnk_banks')
  const create = (code: string, name: string) => {
    const id = insert(ctx, 'bnk_banks', { empresa_id: ctx.empresaId, code, name, is_active: true, ...stamps(ctx) })
    banks.set(code, id)
    add(ctx.report, 'bnk_banks')
    return id
  }
  for (const r of ctx.src.rows('BANCOS')) {
    const code = upper(r['codban'])
    if (code && !banks.has(code)) create(code, str(r['nombre']) || `Banco ${code}`)
  }
  return (code) => banks.get(code || '??') ?? create(code || '??', '(banco no encontrado en el sistema anterior)')
}

// CTABANCO → bnk_accounts. An account already here (by number) is reused as it is.
export function importAccounts(ctx: BankCtx): Map<string, BankAccountInfo> {
  const bankId = importBanks(ctx)
  const existing = new Map((ctx.db.prepare(
    'SELECT id, number, gl_account_id, opening_date, opening_balance FROM bnk_accounts WHERE empresa_id = ?',
  ).all(ctx.empresaId) as Record<string, string>[]).map((r) => [r['number']!.toUpperCase(), {
    id: r['id']!, number: r['number']!, glAccountId: r['gl_account_id']!, openingDate: r['opening_date']!, openingBalance: r['opening_balance']!,
  }]))
  const out = new Map<string, BankAccountInfo>()
  const currencies = new Set<string>()
  for (const r of ctx.src.rows('CTABANCO', true)) {
    const number = str(r['ctabanco'])
    if (!number) continue
    const known = existing.get(number.toUpperCase())
    if (known) {
      out.set(number, known)
      continue
    }
    currencies.add(String(r['moneda'] ?? ''))
    const glCode = str(r['cuenta'])
    const glAccountId = ctx.accounts.get(glCode.toUpperCase())
    if (!glAccountId) {
      note(ctx.report, 'cuenta_banco_sin_contable', `${number}: ${glCode || '(vacía)'}`)
      continue
    }
    const last = str(r['corre'])
    const openingDate = iso(r['fechasal']) ?? '1900-01-01'
    const openingBalance = amount(r, 'saldoi')
    const id = insert(ctx, 'bnk_accounts', {
      empresa_id: ctx.empresaId, number, name: str(r['nombrecta']) || number, bank_id: bankId(upper(r['codban'])),
      kind: ACCOUNT_KINDS[int(r['tipo']) ?? 0] ?? 'otra', gl_account_id: glAccountId, opening_balance: openingBalance, opening_date: openingDate,
      opened_on: iso(r['fapertura']), maturity_date: iso(r['vencim']),
      next_check_number: /^\d{1,10}$/.test(last) ? String(BigInt(last) + 1n).padStart(last.length, '0') : null,
      liof_exempt: r['cexenta'] === true,
      // The legacy flag has no control on screen and its report ignores it: every account counts.
      affects_availability: true, notes: str(r['observ']).slice(0, 250) || null, is_active: true, legacy_key: number, ...stamps(ctx),
    })
    add(ctx.report, 'bnk_accounts')
    out.set(number, { id, number, glAccountId, openingDate, openingBalance })
  }
  if (currencies.size > 1) note(ctx.report, 'varias_monedas', [...currencies].join(', '))
  return out
}

function kindOf(r: Row): BnkTypeKind {
  if (r['es_cheque'] === true) return 'check'
  if (/TRANSF/.test(upper(r['nombre_ope'])) || /^TR/.test(upper(r['nombre']))) return 'transfer'
  if (r['es_remesa'] === true) return 'deposit'
  if (r['es_nc'] === true) return 'debit_note'
  return r['es_na'] === true ? 'credit_note' : 'other'
}
const FIXED: Partial<Record<BnkTypeKind, BnkDirection>> = { check: 'out', deposit: 'in', debit_note: 'out', credit_note: 'in', transfer: 'out' }

// TMOV → bnk_transaction_types, by the legacy digit. A type whose flags contradict
// its direction becomes 'other', which has no fixed direction.
export function importTypes(ctx: BankCtx): (legacy: string) => TypeInfo {
  const existing = new Map((ctx.db.prepare('SELECT id, code, kind, direction FROM bnk_transaction_types WHERE empresa_id = ?')
    .all(ctx.empresaId) as (TypeInfo & { code: string })[]).map((r) => [r.code, r]))
  const out = new Map<string, TypeInfo>()
  const fallbackEntryType = () => {
    const first = [...ctx.entryTypes.values()][0]
    if (!first) throw new Error('No hay tipos de partida: importe primero la contabilidad.')
    return first
  }
  const create = (code: string, name: string, kind: BnkTypeKind, direction: BnkDirection, entryType: string, active: boolean): TypeInfo => {
    const known = existing.get(code)
    if (known) return known
    const entryTypeId = ctx.entryTypes.get(entryType)
    if (!entryTypeId) note(ctx.report, 'tipo_sin_partida', `${code}: ${entryType || '(vacío)'}`)
    const id = insert(ctx, 'bnk_transaction_types', {
      empresa_id: ctx.empresaId, code, name, kind, direction, entry_type_id: entryTypeId ?? fallbackEntryType(), is_active: active, ...stamps(ctx),
    })
    add(ctx.report, 'bnk_transaction_types')
    const info = { id, kind, direction }
    existing.set(code, { ...info, code })
    return info
  }
  for (const r of ctx.src.rows('TMOV')) {
    const legacy = str(r['tipo'] === null ? '' : String(r['tipo']))
    if (!legacy || out.has(legacy)) continue
    const direction: BnkDirection = int(r['tipo_ope']) === 1 ? 'in' : 'out'
    let kind = kindOf(r)
    if (FIXED[kind] && FIXED[kind] !== direction) {
      note(ctx.report, 'tipo_contradictorio', `${legacy} ${str(r['nombre_ope'])}`)
      kind = 'other'
    }
    out.set(legacy, create((upper(r['nombre']) || `T${legacy}`).slice(0, 7), str(r['nombre_ope']) || str(r['nombre']) || `Tipo ${legacy}`, kind, direction, upper(r['tipopar']), true))
  }
  return (legacy) => {
    const known = out.get(legacy)
    if (known) return known
    note(ctx.report, 'tipo_no_encontrado', legacy || '(vacío)')
    const made = create(`T${legacy || '?'}`.slice(0, 7), '(operación no encontrada en el sistema anterior)', 'other', 'out', '', false)
    out.set(legacy, made)
    return made
  }
}
