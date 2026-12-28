import { and, eq, ne } from 'drizzle-orm'
import { nextNumber, RuleError, type Ctx } from '@accounting/shared/server'
import { bnkAccounts as a, bnkDocuments as d } from '../schema.js'
import { bankAccounts } from './catalogs.js'
import { numberKey } from './common.js'

type Slot = { accountId: string; typeId: string; kind: string; period: string }

function taken(ctx: Ctx, slot: Slot, number: string, exceptId?: string): boolean {
  const check = slot.kind === 'check'
  const same = check
    ? eq(d.kind, 'check')
    : and(eq(d.typeId, slot.typeId), eq(d.period, slot.period), eq(d.status, 'issued'))
  return !!ctx.db.select({ id: d.id }).from(d).where(and(
    eq(d.accountId, slot.accountId), eq(d.numberKey, numberKey(number)), same, exceptId ? ne(d.id, exceptId) : undefined,
  )).get()
}

export function assertFreeNumber(ctx: Ctx, slot: Slot, number: string, exceptId?: string): void {
  if (slot.kind === 'check' && !/^\d+$/.test(number)) throw new RuleError('El número de cheque lleva solo dígitos.', 400, 'number_invalid')
  if (taken(ctx, slot, number, exceptId)) {
    throw new RuleError(
      slot.kind === 'check' ? `El cheque ${number} ya fue usado en esta cuenta.` : `Ya existe un documento ${number} de este tipo en el mes.`,
      409, 'number_duplicate',
    )
  }
}

const following = (n: string) => String(BigInt(n) + 1n).padStart(n.length, '0')

// The number given, or the next free one; keeps the account's check counter ahead.
export function takeNumber(ctx: Ctx, slot: Slot, wanted?: string): string {
  let number = wanted?.trim() ?? ''
  if (number) assertFreeNumber(ctx, slot, number)
  else if (slot.kind === 'check') {
    number = bankAccounts.row(ctx, slot.accountId).nextCheckNumber ?? ''
    if (!number) throw new RuleError('Escriba el número del cheque o indique el próximo cheque en la cuenta bancaria.', 400, 'number_required')
    while (taken(ctx, slot, number)) number = following(number)
  } else {
    do number = nextNumber(ctx, 'bnk_document', `${slot.accountId}:${slot.typeId}`)
    while (taken(ctx, slot, number))
  }
  if (slot.kind === 'check') advanceCheckNumber(ctx, slot.accountId, number)
  return number
}

function advanceCheckNumber(ctx: Ctx, accountId: string, used: string): void {
  const current = bankAccounts.row(ctx, accountId).nextCheckNumber
  // A number typed out of order (a second checkbook) does not move the counter back.
  if (current && BigInt(used) < BigInt(current)) return
  ctx.db.update(a).set({ nextCheckNumber: following(used) }).where(eq(a.id, accountId)).run()
}
