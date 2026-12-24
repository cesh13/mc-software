import { eq } from 'drizzle-orm'
import { RuleError, nowIso } from '@accounting/shared/server'
import type { Entry, renumberEntryInput } from '@accounting/shared'
import type { z } from 'zod'
import { glJournalEntries as e } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { getEntry, loadEntry } from './entry-detail.js'
import { assertEditable } from './entry-rules.js'
import { getEntryType } from './entry-types.js'
import { isNumberTaken, padNumber } from './numbering.js'
import { assertPeriodOpen } from './periods.js'

// "Cambiar número a un comprobante": same type and month, another free number.
// Entries of other modules keep the number the ledger gave them.
export function renumberEntry(ctx: Ctx, id: string, input: z.output<typeof renumberEntryInput>): Entry {
  inTx(ctx, (tx) => {
    const row = loadEntry(tx, id)
    assertEditable(row)
    assertPeriodOpen(tx, row.period)
    const type = getEntryType(tx, row.entryTypeId)
    const value = Number(input.number)
    const number = padNumber(value, type.numberWidth)
    if (value <= 0) throw new RuleError('El número debe ser mayor que cero.', 400, 'invalid_number')
    if (number === row.number) throw new RuleError('La partida ya tiene ese número.', 409, 'number_unchanged')
    if (isNumberTaken(tx, row.period, type.id, value, id)) {
      throw new RuleError(`El número ${number} ya está asignado en ese mes (puede ser de una partida anulada).`, 409, 'number_taken')
    }
    tx.db.update(e).set({ number, updatedAt: nowIso() }).where(eq(e.id, id)).run()
    auditIn(tx, 'cambiar_numero', 'journal_entry', id, {
      period: row.period, type: type.code, from: row.number, to: number, reason: input.reason,
    })
  })
  return getEntry(ctx, id)
}
