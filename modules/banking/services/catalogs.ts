import { and, asc, eq, lte, or } from 'drizzle-orm'
import { BNK_KIND_DIRECTION, BNK_TYPE_KIND_LABELS, type Bank, type BankAccount, type BnkDirection, type BnkTypeKind, type TransactionType } from '@accounting/shared'
import { assertAccount, catalog, RuleError, type Ctx } from '@accounting/shared/server'
import { coaAccountsRef as coa, glEntryTypesRef as et } from '../refs.js'
import { bnkAccounts as a, bnkBanks as b, bnkDocuments as d, bnkTransactionTypes as t } from '../schema.js'

export const banks = catalog<Bank>({ table: b, entity: 'banco', noun: 'un banco', label: 'El banco' })

export const transactionTypes = catalog<TransactionType>({
  table: t, entity: 'tipo_movimiento_bancario', noun: 'un tipo de movimiento', label: 'El tipo de movimiento',
  validate(ctx, input) {
    const kind = input['kind'] as BnkTypeKind
    const expected = BNK_KIND_DIRECTION[kind]
    if (expected && expected !== (input['direction'] as BnkDirection)) {
      const way = expected === 'in' ? 'entra dinero' : 'sale dinero'
      throw new RuleError(`Un tipo "${BNK_TYPE_KIND_LABELS[kind]}" debe indicar que ${way}.`, 400, 'direction_invalid')
    }
    const type = ctx.db.select().from(et).where(and(eq(et.id, input['entryTypeId'] as string), eq(et.empresaId, ctx.empresaId))).get()
    if (!type) throw new RuleError('El tipo de partida no existe en esta empresa.', 400, 'entry_type_invalid')
  },
})

type AccountRow = typeof a.$inferSelect
const rows = catalog<AccountRow>({
  table: a, entity: 'cuenta_bancaria', noun: 'una cuenta bancaria', label: 'La cuenta bancaria',
  validate(ctx, input, before) {
    banks.get(ctx, input['bankId'] as string)
    if (before && before.glAccountId !== input['glAccountId'] && firstDocument(ctx, before.id)) {
      throw new RuleError('La cuenta ya tiene movimientos: no se puede cambiar su cuenta contable. Cree otra cuenta bancaria.', 409, 'account_in_use')
    }
    if (!before || before.glAccountId !== input['glAccountId']) {
      assertAccount(ctx, input['glAccountId'] as string, 'cuenta contable', ['activo'])
    }
    if (before && firstDocument(ctx, before.id, input['openingDate'] as string)) {
      throw new RuleError('Hay movimientos en esa fecha o antes: la fecha del saldo inicial debe ser anterior al primer movimiento.', 409, 'opening_date_invalid')
    }
  },
})

// Any movement of the account, dated up to `until` when given.
function firstDocument(ctx: Ctx, accountId: string, until?: string) {
  return ctx.db.select({ id: d.id }).from(d)
    .where(and(or(eq(d.accountId, accountId), eq(d.destAccountId, accountId)), until ? lte(d.date, until) : undefined)).limit(1).get()
}

function views(ctx: Ctx, list: AccountRow[]): BankAccount[] {
  const names = new Map(ctx.db.select({ id: a.id, bankCode: b.code, bankName: b.name, code: coa.code, name: coa.name })
    .from(a).innerJoin(b, eq(b.id, a.bankId)).innerJoin(coa, eq(coa.id, a.glAccountId))
    .where(eq(a.empresaId, ctx.empresaId)).all().map((r) => [r.id, r]))
  return list.map((r) => {
    const n = names.get(r.id)!
    return {
      id: r.id, code: r.code, number: r.code, name: r.name, bankId: r.bankId, bankCode: n.bankCode, bankName: n.bankName,
      kind: r.kind, glAccountId: r.glAccountId, glAccountCode: n.code, glAccountName: n.name,
      openingBalance: r.openingBalance, openingDate: r.openingDate, openedOn: r.openedOn, maturityDate: r.maturityDate,
      interestRate: r.interestRate, nextCheckNumber: r.nextCheckNumber, liofExempt: r.liofExempt,
      affectsAvailability: r.affectsAvailability, notes: r.notes, isActive: r.isActive,
    }
  })
}

// The account number is its code.
const toRow = ({ number, ...rest }: Record<string, unknown>) => (number === undefined ? rest : { ...rest, code: number }) as { code: string }

export const bankAccounts = {
  row: rows.get,
  rows: (ctx: Ctx) => ctx.db.select().from(a).where(eq(a.empresaId, ctx.empresaId)).orderBy(asc(a.code)).all(),
  get: (ctx: Ctx, id: string): BankAccount => views(ctx, [rows.get(ctx, id)])[0]!,
  list: (ctx: Ctx, inactive = false) => views(ctx, rows.list(ctx, inactive)),
  create: (ctx: Ctx, input: Record<string, unknown>) => views(ctx, [rows.create(ctx, toRow(input))])[0]!,
  update: (ctx: Ctx, id: string, input: Record<string, unknown>) => views(ctx, [rows.update(ctx, id, toRow(input))])[0]!,
  setActive: (ctx: Ctx, id: string, active: boolean) => views(ctx, [rows.setActive(ctx, id, active)])[0]!,
}
