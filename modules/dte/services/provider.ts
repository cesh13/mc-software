import type { Dte, ServiceContext } from '@accounting/shared/server'
import { fromService, settingsOf } from '../lib/context.js'
import { deliver, dueDocuments, reconcile, transmit } from './delivery.js'
import { reportContingencies } from './contingency.js'
import { requestInvalidation, sendInvalidations } from './invalidation.js'
import { discard, findDoc, issue, replace } from './issue.js'
import { statusOf } from './status.js'

// Implementation of the `dte` contract (contratos.md §6).
export function dteProvider(s: ServiceContext): Dte {
  const ctx = fromService(s)
  return {
    issue: (req) => issue(ctx, req),
    replace: (req) => replace(ctx, req),
    discard: (ref, reason) => discard(ctx, ref, reason),
    requestInvalidation: (ref, req) => requestInvalidation(ctx, ref, req),
    status: (ref) => {
      const doc = findDoc(ctx, ref)
      return doc ? statusOf(ctx, doc) : null
    },
    transmit: async (ref, opts) => {
      const doc = findDoc(ctx, ref)
      if (doc?.state === 'invalidacion_pendiente') await sendInvalidations(ctx, doc.id)
      return transmit(ctx, ref, opts?.waitMs ?? settingsOf(ctx).get<number>('dte', 'waitSeconds') * 1000)
    },
    reconcile: (ref) => reconcile(ctx, ref),
  }
}

// One round of the queue: documents, invalidations and contingency events.
export async function runQueue(s: ServiceContext): Promise<void> {
  const ctx = fromService(s)
  const steps = [
    ...dueDocuments(ctx).map((id) => () => deliver(ctx, id)),
    () => sendInvalidations(ctx),
    () => reportContingencies(ctx),
  ]
  for (const step of steps) {
    try {
      await step()
    } catch (e) {
      // Missing credentials or an event with wrong data: the screen shows it; the rest goes on.
      console.warn('[dte]', e instanceof Error ? e.message : e)
    }
  }
}
