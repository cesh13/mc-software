import { Decimal } from 'decimal.js'
import { lastDayOfPeriod, periodFromSalfec, toMoney, ZERO, type BnkDirection } from '@accounting/shared'
import { reattributeEntries, type Reattribution } from '../common/reattribute.js'
import { str, type Row } from '../contac/source.js'
import { add, note } from '../inventory/types.js'
import type { BankAccountInfo, TypeInfo } from './catalogs.js'
import {
  amount, entryKey, insert, iso, numberKey, stamps, uniqueNumbers, type BankCtx, type GlEntry, type GlLine, type ImportedDocument,
} from './context.js'

// What MOVQUE and the documents of Cuentas por pagar need to find a cheque again.
export const bankKey = (r: Row): string => [r['salfec'], r['ctabanco'], r['tipo'] === null ? '' : String(r['tipo']), r['numdoc']].map(str).join('|')
const entryOf = (r: Row): string => entryKey(r['salfec'], r['tipopar'], r['numero'])
const net = (l: GlLine): Decimal => l.debit.minus(l.credit)
const isVoided = (r: Row, value: string) =>
  r['anulado'] === true || (value === ZERO && /\bANULAD[OA]\b/i.test(`${str(r['a_nombre'])} ${str(r['concepto'])}`))

// Sum of what each cheque pays to suppliers: those lines are not its counterpart.
export type PaidByCheck = Map<string, Decimal>

// The bank line of the entry decides the direction: MOVIBAN.TIPO_OPE is wrong in
// most transfers (business-rules.md §3.3).
function bankLine(ctx: BankCtx, entry: GlEntry | null, account: BankAccountInfo, value: string, type: TypeInfo, used: Set<string>, label: string) {
  const lines = (entry?.lines ?? []).filter((l) => l.accountId === account.glAccountId && !net(l).isZero())
  const sum = lines.reduce((a, l) => a.plus(net(l)), new Decimal(0))
  const matching = lines.filter((l) => net(l).abs().equals(value) && !used.has(l.id))
  const exact = matching.find((l) => net(l).isPos() === (type.direction === 'in')) ?? matching[0]
  let direction: BnkDirection = type.direction
  if (exact) direction = net(exact).isPos() ? 'in' : 'out'
  else if (!sum.isZero()) direction = sum.isPos() ? 'in' : 'out'
  else if (entry && value !== ZERO) note(ctx.report, 'sin_linea_banco', label)
  // Several bank lines can add up to the movement: then nothing differs.
  if (!exact && lines.length && !sum.abs().equals(value)) note(ctx.report, 'monto_distinto', `${label}: ${value} / ${toMoney(sum.abs())}`)
  if (exact) used.add(exact.id)
  return { exact, direction }
}

// Entry lines the person captured: everything but the bank and the suppliers it
// pays. Null when they cannot be told apart, so the entry stays with the ledger.
function counterpart(ctx: BankCtx, entry: GlEntry, bank: GlLine, paid: Decimal | undefined, supplierAccountId: string | undefined): GlLine[] | null {
  const rest = entry.lines.filter((l) => l !== bank && !net(l).isZero())
  if (!paid || paid.isZero()) return rest
  const suppliers = rest.filter((l) => l.accountId === supplierAccountId)
  return suppliers.reduce((a, l) => a.plus(net(l)), new Decimal(0)).equals(paid) ? rest.filter((l) => !suppliers.includes(l)) : null
}

// MOVIBAN → bnk_documents. DETABANK is not imported: the ledger holds the entry.
export function importBankDocuments(
  ctx: BankCtx, accounts: Map<string, BankAccountInfo>, typeOf: (legacy: string) => TypeInfo, paid: PaidByCheck, supplierAccounts: Map<string, string>,
): Map<string, ImportedDocument> {
  const { report } = ctx
  const out = new Map<string, ImportedDocument>()
  const usedLines = new Set<string>()
  const owned: Reattribution[] = []
  const numbers = uniqueNumbers((number, reason) => note(report, reason === 'vacio' ? 'numero_vacio' : 'numero_repetido', number))
  const rows = [...ctx.src.rows('MOVIBAN', true)]
  // An entry that several movements share belongs to none: voiding one would undo the others.
  const uses = new Map<string, number>()
  for (const r of rows) uses.set(entryOf(r), (uses.get(entryOf(r)) ?? 0) + 1)
  for (const r of rows) {
    const key = bankKey(r)
    const label = key.split('|').join(' ')
    const account = accounts.get(str(r['ctabanco']))
    if (!account) {
      note(report, 'movimiento_sin_cuenta', label)
      continue
    }
    const salfec = str(r['salfec'])
    const period = /^\d{4}(0[1-9]|1[0-2])$/.test(salfec) ? periodFromSalfec(salfec) : iso(r['fecha'])?.slice(0, 7)
    if (!period) {
      note(report, 'movimiento_sin_fecha', label)
      continue
    }
    const date = iso(r['fecha']) ?? lastDayOfPeriod(period)
    const type = typeOf(r['tipo'] === null ? '' : String(r['tipo']))
    const value = toMoney(new Decimal(amount(r, 'monto')).abs())
    const voided = isVoided(r, value)
    const entry = ctx.entry(entryOf(r))
    if (!entry && !voided) note(report, 'partida_no_encontrada', label)
    const { exact, direction } = voided ? { exact: undefined, direction: type.direction } : bankLine(ctx, entry, account, value, type, usedLines, label)
    if (value === ZERO && !voided) note(report, 'monto_cero', label)
    if (date <= account.openingDate) note(report, 'antes_del_saldo_inicial', label)
    const supplierCode = str(r['provedor']).toUpperCase()
    const partyId = supplierCode ? ctx.suppliers.get(supplierCode) ?? null : null
    if (supplierCode && !partyId) note(report, 'proveedor_no_encontrado', `${supplierCode} (${label})`)
    if (r['conciliado'] === true) note(report, 'conciliado', label)

    const shared = !!entry && uses.get(entryOf(r))! > 1
    if (shared && !voided) note(report, 'partida_compartida', label)
    const manual = entry && exact && !shared ? counterpart(ctx, entry, exact, paid.get(key), supplierAccounts.get(supplierCode)) : null
    if (entry && exact && !shared && !manual) note(report, 'pago_distinto_en_partida', label)
    const owns = !!manual
    if (entry && !voided) ctx.claimed.add(entry.id)

    const slot = type.kind === 'check' ? `${account.id}|check` : `${account.id}|${type.id}|${period}`
    const number = numbers(slot, str(r['numdoc']).slice(0, 16))
    const id = insert(ctx, 'bnk_documents', {
      empresa_id: ctx.empresaId, account_id: account.id, type_id: type.id, kind: type.kind, direction, number, number_key: numberKey(number),
      date, period, amount: value, liof_amount: ZERO, payee_name: str(r['a_nombre']).slice(0, 100) || null, concept: str(r['concepto']).slice(0, 200),
      party_id: partyId, post_dated_for: r['postfe'] === true ? iso(r['fcobro']) : null, status: voided ? 'voided' : 'issued',
      void_reason: voided ? 'Anulado en el sistema anterior' : null, origin: 'importado', gl_entry_id: entry?.id ?? null, owns_entry: owns,
      gl_line_id: exact?.id ?? null, printed_at: type.kind === 'check' && r['impreso'] === true ? `${date}T00:00:00.000Z` : null,
      signed_on: iso(r['fecfirma']), delivered_on: iso(r['fecentrega']), received_by: str(r['recibe']) || null, cashed: r['cobrado'] === true,
      legacy_key: key, created_by: ctx.userId, ...stamps(ctx),
    })
    add(report, voided ? 'movimientos_anulados' : 'bnk_documents')
    manual?.forEach((l, i) => insert(ctx, 'bnk_document_lines', {
      document_id: id, line_no: i + 1, account_id: l.accountId, cost_center_id: l.costCenterId, detail: l.detail.slice(0, 200),
      debit: toMoney(l.debit), credit: toMoney(l.credit),
    }))
    if (owns) owned.push({ legacyKey: entryOf(r), toSource: 'bancos', sourceRef: id, confidence: 'exacta' })
    // A repeated legacy key pays through its first document.
    if (!out.has(key)) out.set(key, { id, date, accountId: account.id, voided })
  }
  reattributeEntries(ctx.db, ctx.empresaId, owned, { userId: ctx.userId, now: ctx.now })
  return out
}
