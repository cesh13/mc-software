import type { SequencesService } from '@accounting/shared/server'
import type { Ctx } from '../lib/context.js'

// Next number of a series ('000001'…). Call inside the transaction that uses it.
export function nextNumber(ctx: Ctx, scope: string, key: string): string {
  const seq = ctx.services.require<SequencesService>('sequences', ctx)
  if (!seq.peek(scope, key)) seq.define({ scope, key, nextValue: 1, width: 6 })
  return seq.next(scope, key).formatted
}
