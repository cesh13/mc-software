import type { Receivables, ServiceContext } from '@accounting/shared/server'
import { fromService } from '../lib/context.js'
import { applied, isDebit, openAmount, partyBalance } from './balances.js'
import { createCharge, findBySource, voidCharge } from './documents.js'
import { accountFor, creditCheck, termsOf } from './terms.js'

// Implementation of the `receivables` contract (contratos.md §4).
export function receivablesProvider(s: ServiceContext): Receivables {
  const ctx = fromService(s)
  return {
    createCharge: (req) => createCharge(ctx, req),
    voidCharge: (ref, opts) => voidCharge(ctx, ref, opts.reason),
    balance: (q) => {
      if (q.partyId) return partyBalance(ctx, q.partyId, q.at)
      const doc = q.sourceRef ? findBySource(ctx, { source: 'ventas', sourceRef: q.sourceRef }) : null
      return doc && isDebit(doc.kind) ? openAmount(doc, applied(ctx, q.at)) : '0.00'
    },
    terms: (partyId) => termsOf(ctx, partyId),
    accountFor: (partyId) => accountFor(ctx, partyId),
    creditCheck: (q) => creditCheck(ctx, q),
  }
}
