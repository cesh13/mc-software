import { and, eq } from 'drizzle-orm'
import type { Payables, LedgerPosting, Ctx } from '@accounting/shared/server'
import { notFound, RuleError, settingsOf } from '@accounting/shared/server'
import { bnkDocuments as d } from '../schema.js'

export type DocRow = typeof d.$inferSelect
export const SOURCE = 'bancos' as const

export const ledgerOf = (ctx: Ctx) => ctx.services.require<LedgerPosting>('ledger', ctx)
// Null when accounts-payable is off for this empresa.
export const payablesOf = (ctx: Ctx) => ctx.services.get<Payables>('payables', ctx)

export function docRow(ctx: Ctx, id: string): DocRow {
  const row = ctx.db.select().from(d).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!row) throw notFound('El documento')
  return row
}

// '000123' and '123' are the same number.
export const numberKey = (n: string) => n.trim().toUpperCase().replace(/^0+(?=.)/, '')

export function liofAccount(ctx: Ctx): string {
  const id = settingsOf(ctx).get<string | null>('banking', 'liofAccountId')
  if (!id) {
    throw new RuleError('Falta elegir la cuenta del impuesto a operaciones financieras (Bancos › Configuración).', 409, 'liof_account_missing')
  }
  return id
}
