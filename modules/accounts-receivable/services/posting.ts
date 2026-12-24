import { addMoney, type Money, type PostLine } from '@accounting/shared'
import { fail, ledgerOf, MODULE, periodsOf, settingsOf, SOURCE, today, type Ctx } from '../lib/context.js'

export type Side = { accountId: string; amount: Money; detail?: string }

// Entry of a receipt, deposit or internal document. Null when posting is off.
export function postEntry(ctx: Ctx, sourceRef: string, date: string, concept: string, debits: Side[], credits: Side[]): string | null {
  const s = settingsOf(ctx)
  if (!s.get<boolean>(MODULE, 'postToGl')) return null
  const entryTypeId = s.get<string | null>(MODULE, 'entryTypeId')
  if (!entryTypeId) throw fail('Falta elegir el tipo de partida (Cuentas por cobrar › Configuración).', 'entry_type_missing')
  const lines: PostLine[] = [
    ...merge(debits).map((x) => ({ accountId: x.accountId, debit: x.amount, credit: '0.00', detail: x.detail })),
    ...merge(credits).map((x) => ({ accountId: x.accountId, debit: '0.00', credit: x.amount, detail: x.detail })),
  ]
  return ledgerOf(ctx).post({ source: SOURCE, sourceRef, entryTypeId, date, concept: concept.slice(0, 120), lines }).entryId
}

function merge(sides: Side[]): Side[] {
  const by = new Map<string, Side>()
  for (const s of sides) {
    const prev = by.get(s.accountId)
    by.set(s.accountId, prev ? { ...prev, amount: addMoney(prev.amount, s.amount) } : s)
  }
  return [...by.values()]
}

export function voidEntry(ctx: Ctx, sourceRef: string, date: string, reason: string): void {
  const ref = { source: SOURCE, sourceRef }
  if (ledgerOf(ctx).find(ref)) ledgerOf(ctx).void(ref, { date, reason })
}

// Open month: as if it had never existed. Closed month: it stops counting today.
export function voidDate(ctx: Ctx, date: string): string {
  const open = periodsOf(ctx).status(date, 'ar') === 'open' && periodsOf(ctx).status(date, 'gl') === 'open'
  if (open) return date
  periodsOf(ctx).assertOpen(today(), ['ar'])
  return today()
}
