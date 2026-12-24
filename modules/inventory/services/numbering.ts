import { and, eq } from 'drizzle-orm'
import type { SequencesService } from '@accounting/shared/server'
import { invDocuments as d } from '../schema.js'
import type { Ctx } from '../lib/context.js'

// Next number of a series ('000001'…). Call inside the transaction that uses it.
// Documents imported from the legacy system keep their own numbers, so for
// documents the ones already used by the type are skipped.
export function nextNumber(ctx: Ctx, scope: string, key: string): string {
  const seq = ctx.services.require<SequencesService>('sequences', ctx)
  if (!seq.peek(scope, key)) seq.define({ scope, key, nextValue: 1, width: 6 })
  for (;;) {
    const number = seq.next(scope, key).formatted
    if (scope !== 'inv_document' || !documentNumberUsed(ctx, key, number)) return number
  }
}

const documentNumberUsed = (ctx: Ctx, typeId: string, number: string): boolean =>
  !!ctx.db.select({ id: d.id }).from(d).where(and(eq(d.empresaId, ctx.empresaId), eq(d.typeId, typeId), eq(d.number, number))).get()
