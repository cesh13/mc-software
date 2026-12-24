import { and, asc, desc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { DTE_STATES, DTE_TYPES, isIsoDate, type DteAttempt, type DteNumberingScope, type DteRow, type DteState } from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { dteAttempts as a, dteDocuments as d, dteEstablishments as e } from '../schema.js'
import { settingsOf, type Ctx } from '../lib/context.js'
import { deadlineOf } from './invalidation.js'
import { statusOf } from './status.js'

const date = z.string().refine(isIsoDate, 'Fecha inválida.').optional()
export const listQuery = z.object({
  from: date, to: date,
  type: z.enum(DTE_TYPES).optional(),
  // 'pendientes' groups everything that still needs something.
  state: z.enum([...DTE_STATES, 'pendientes']).optional(),
})
const OPEN: DteState[] = ['pendiente', 'firmado', 'enviado', 'rechazado', 'contingencia', 'invalidacion_pendiente']

const base = (ctx: Ctx) => ctx.db.select({ doc: d, est: { code: e.code, pos: e.pos } }).from(d).innerJoin(e, eq(e.id, d.establishmentId))
type Row = ReturnType<ReturnType<typeof base>['all']>[number]

const toRow = (ctx: Ctx, { doc, est }: Row): DteRow => ({
  ...statusOf(ctx, doc), number: null, sourceRef: doc.sourceRef, receptorName: doc.receptorName, total: doc.total,
  establishment: est.code + est.pos, invalidateUntil: doc.state === 'aceptado' ? deadlineOf(ctx, doc) : null,
})

export function listDocuments(ctx: Ctx, q: z.output<typeof listQuery>): DteRow[] {
  const conds: SQL[] = [eq(d.empresaId, ctx.empresaId)]
  if (q.from) conds.push(gte(d.issueDate, q.from))
  if (q.to) conds.push(lte(d.issueDate, q.to))
  if (q.type) conds.push(eq(d.type, q.type))
  if (q.state) conds.push(q.state === 'pendientes' ? inArray(d.state, OPEN) : eq(d.state, q.state))
  return base(ctx).where(and(...conds)).orderBy(desc(d.issueDate), desc(d.createdAt)).limit(1000).all().map((r) => toRow(ctx, r))
}

export function getDocument(ctx: Ctx, id: string) {
  const r = base(ctx).where(and(eq(d.id, id), eq(d.empresaId, ctx.empresaId))).get()
  if (!r) throw new RuleError('El documento no existe.', 404, 'not_found')
  const attempts: DteAttempt[] = ctx.db.select({ id: a.id, at: a.at, action: a.action, outcome: a.outcome, code: a.code, message: a.message })
    .from(a).where(eq(a.documentId, id)).orderBy(asc(a.at)).all()
  return { ...toRow(ctx, r), json: JSON.parse(r.doc.json) as Record<string, unknown>, signed: r.doc.signed, attemptLog: attempts }
}

// Correlatives never used (missing) and used by documents that never became valid,
// per series. A series is what shares one correlative (numberingScope).
export function numberGaps(ctx: Ctx, year: string) {
  const scope = settingsOf(ctx).get<DteNumberingScope>('dte', 'numberingScope')
  const rows = ctx.db.select({ env: d.environment, controlNo: d.controlNo, state: d.state }).from(d)
    .where(and(eq(d.empresaId, ctx.empresaId), eq(d.issueYear, year))).all()
    .map((r) => ({ ...r, n: Number(r.controlNo.slice(-15)) })).sort((x, y) => x.n - y.n)
  const series = new Map<string, { series: string; environment: string; first: number; last: number; missing: number[]; unused: string[] }>()
  for (const r of rows) {
    // DTE-03-M001P001-…
    const name = scope === 'empresa' ? 'Toda la empresa' : scope === 'establecimiento' ? r.controlNo.slice(7, 11) : r.controlNo.slice(0, 15)
    const key = `${r.env}:${name}`
    const s = series.get(key) ?? { series: name, environment: r.env, first: r.n, last: r.n, missing: [], unused: [] }
    for (let k = s.last + 1; k < r.n && s.missing.length < 500; k++) s.missing.push(k)
    s.last = r.n
    if (r.state === 'descartado' || r.state === 'rechazado') s.unused.push(r.controlNo)
    series.set(key, s)
  }
  return [...series.values()]
}
