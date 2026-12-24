import { and, eq } from 'drizzle-orm'
import { normalizeNrc, type TaxReassignResult, type taxReassignInput } from '@accounting/shared'
import { RuleError, nowIso } from '@accounting/shared/server'
import type { z } from 'zod'
import { taxEntries as e } from '../schema.js'
import { auditIn, inTx, partiesOf, periodsOf, type Ctx } from '../lib/context.js'
import { noDash } from './annexes/format.js'
import { assertNotDuplicate } from './checks.js'
import { OWN_SOURCES } from './entries-write.js'

// Corrects a mistyped NRC or NIT in the documents already registered (legacy
// "Cambiar el No. de Registro"). Unlike the old one it checks the new party,
// shows the effect first, and leaves closed months and other modules alone.
export function reassignParty(ctx: Ctx, input: z.output<typeof taxReassignInput>): TaxReassignResult {
  const party = partiesOf(ctx)?.get(ctx.db, input.partyId)
  if (!party) throw new RuleError('El cliente o proveedor no existe.', 400, 'party_not_found')
  const nrc = normalizeNrc(input.from)
  const plain = noDash(input.from)
  const rows = ctx.db.select().from(e).where(and(eq(e.empresaId, ctx.empresaId), eq(e.status, 'activo'))).all()
    .filter((r) => (nrc && r.partyNrc === nrc) || [r.partyNit, r.partyDui].some((v) => v && noDash(v) === plain))
  if (!rows.length) throw new RuleError('No hay documentos con ese número de registro, NIT o DUI.', 404, 'not_found')

  const periods = periodsOf(ctx)
  const statusOf = (r: (typeof rows)[number]) =>
    !OWN_SOURCES.includes(r.sourceModule) ? 'otro_modulo' as const : periods.status(r.period, 'tax') === 'open' ? 'cambia' as const : 'cerrado' as const
  const groups = new Map<string, TaxReassignResult['periods'][number]>()
  for (const r of rows) {
    const status = statusOf(r)
    const key = `${r.period}|${r.book}|${status}`
    const g = groups.get(key) ?? { book: r.book, period: r.period, status, count: 0 }
    g.count++
    groups.set(key, g)
  }
  const target = rows.filter((r) => statusOf(r) === 'cambia')
  if (!input.dryRun) {
    if (!target.length) throw new RuleError('Todos esos documentos son de meses cerrados o de otro módulo.', 409, 'nothing_to_change')
    inTx(ctx, (tx) => {
      const next = { partyId: party.id, partyName: party.name, partyNrc: party.nrc, partyNit: party.nit, partyDui: party.dui }
      for (const r of target) {
        assertNotDuplicate(tx, { ...r, ...next }, r.sourceModule, r.id)
        tx.db.update(e).set({ ...next, updatedAt: nowIso() }).where(eq(e.id, r.id)).run()
        auditIn(tx, 'cambiar-registro', 'renglon_iva', r.id, {
          before: { name: r.partyName, nrc: r.partyNrc, nit: r.partyNit, dui: r.partyDui },
          after: { name: party.name, nrc: party.nrc, nit: party.nit, dui: party.dui },
        })
      }
    })
  }
  return {
    dryRun: input.dryRun, changed: target.length, to: party.name,
    periods: [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => g),
  }
}
