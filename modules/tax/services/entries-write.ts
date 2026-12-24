import { and, eq, inArray } from 'drizzle-orm'
import {
  TAX_AMOUNT_KEYS, ZERO, normalizeDui, normalizeNit, normalizeNrc, periodOfDate, taxTotal,
  type TaxAmountKey, type TaxEntrySource, type TaxEntryValues, type TaxVoidKind,
} from '@accounting/shared'
import { RuleError, newId, nowIso } from '@accounting/shared/server'
import { taxEntries as e } from '../schema.js'
import { auditIn, inTx, partiesOf, periodsOf, type Ctx } from '../lib/context.js'
import { assertCaptureDate, assertContent, assertNotDuplicate, assertPeriod, type EntryValues } from './checks.js'
import { findRow, type EntryRow } from './entries-read.js'

const ENTITY = 'renglon_iva'
// Entries owned by another module are changed there.
export const OWN_SOURCES: readonly TaxEntrySource[] = ['manual', 'archivo', 'importado']

// Request → row: fills the snapshot from the party and adds up the total.
export function toValues(ctx: Ctx, v: TaxEntryValues, glEntryId: string | null = null): EntryValues {
  const party = v.partyId ? partiesOf(ctx)?.get(ctx.db, v.partyId) ?? null : null
  if (v.partyId && !party) throw new RuleError('El cliente o proveedor no existe.', 400, 'party_not_found')
  const s = v.partySnapshot
  const amounts = Object.fromEntries(TAX_AMOUNT_KEYS.map((k) => [k, v.amounts[k] ?? ZERO])) as Record<TaxAmountKey, string>
  return {
    ...amounts,
    book: v.book, period: v.period ?? periodOfDate(v.documentDate), documentDate: v.documentDate,
    documentTypeCode: v.documentTypeCode, documentClass: v.documentClass,
    number: v.number, numberTo: v.numberTo, resolution: v.resolution, series: v.series,
    partyId: v.partyId, partyName: s.name ?? party?.name ?? null,
    partyNrc: normalizeNrc(s.nrc ?? party?.nrc), partyNit: normalizeNit(s.nit ?? party?.nit), partyDui: normalizeDui(s.dui ?? party?.dui),
    total: taxTotal(v.book, v.amounts),
    generationCode: v.dte?.generationCode ?? null, controlNo: v.dte?.controlNo ?? null, seal: v.dte?.seal ?? null,
    generationCodeTo: v.dte?.generationCodeTo ?? null, controlNoTo: v.dte?.controlNoTo ?? null,
    withholdingNumber: v.withholding?.number ?? null, withholdingSeries: v.withholding?.series ?? null,
    withholdingResolution: v.withholding?.resolution ?? null, withholdingDate: v.withholding?.date ?? null,
    operationType: v.classification?.operationType ?? null, costClass: v.classification?.costClass ?? null,
    sector: v.classification?.sector ?? null, costType: v.classification?.costType ?? null,
    incomeType: v.classification?.incomeType ?? null, incomeCode: v.incomeCode, concept: v.concept, glEntryId,
  }
}

function assertValid(ctx: Ctx, v: EntryValues, source: TaxEntrySource, exceptId?: string): void {
  periodsOf(ctx).assertOpen(v.period, ['tax'])
  assertPeriod(v.book, v.period, v.documentDate)
  if (OWN_SOURCES.includes(source)) assertCaptureDate(ctx, v)
  assertContent(v)
  assertNotDuplicate(ctx, v, source, exceptId)
}

const summary = (v: EntryValues) => ({
  book: v.book, period: v.period, type: v.documentTypeCode, number: v.number, party: v.partyName, total: v.total,
})

// The caller owns the transaction in these three.
export function insertEntry(ctx: Ctx, v: EntryValues, source: TaxEntrySource, sourceRef: string | null = null): string {
  assertValid(ctx, v, source)
  const id = newId()
  const now = nowIso()
  ctx.db.insert(e).values({
    ...v, id, empresaId: ctx.empresaId, sourceModule: source, sourceRef, status: 'activo', createdBy: ctx.userId, createdAt: now, updatedAt: now,
  }).run()
  auditIn(ctx, 'crear', ENTITY, id, { ...summary(v), via: source })
  return id
}

export function changedFields(row: EntryRow, v: Partial<EntryValues>): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {}
  for (const [k, next] of Object.entries(v)) {
    const prev = row[k as keyof EntryRow]
    if (next !== undefined && prev !== next) out[k] = [prev, next]
  }
  return out
}

export function replaceEntry(ctx: Ctx, row: EntryRow, v: EntryValues): void {
  const changes = changedFields(row, v)
  if (Object.keys(changes).length === 0) return
  periodsOf(ctx).assertOpen(row.period, ['tax'])
  assertValid(ctx, v, row.sourceModule, row.id)
  ctx.db.update(e).set({ ...v, updatedAt: nowIso() }).where(eq(e.id, row.id)).run()
  auditIn(ctx, 'modificar', ENTITY, row.id, { ...summary(v), changes })
}

export function voidRow(ctx: Ctx, row: EntryRow, kind: TaxVoidKind, reason: string): void {
  if (row.status === 'anulado') throw new RuleError('El documento ya está anulado.', 409, 'already_voided')
  periodsOf(ctx).assertOpen(row.period, ['tax'])
  const now = nowIso()
  ctx.db.update(e).set({ status: 'anulado', voidKind: kind, voidReason: reason, voidedBy: ctx.userId, voidedAt: now, updatedAt: now })
    .where(eq(e.id, row.id)).run()
  auditIn(ctx, 'anular', ENTITY, row.id, { ...summary(row), kind, reason })
}

function ownRow(ctx: Ctx, id: string): EntryRow {
  const row = findRow(ctx, id)
  if (row.status === 'anulado') throw new RuleError('El documento está anulado; no se puede modificar.', 409, 'already_voided')
  if (!OWN_SOURCES.includes(row.sourceModule)) {
    throw new RuleError('El documento viene de otro módulo: cámbielo o anúlelo en el documento de origen.', 409, 'entry_from_other_module')
  }
  return row
}

export const createManual = (ctx: Ctx, v: TaxEntryValues): string =>
  inTx(ctx, (tx) => insertEntry(tx, toValues(tx, v), 'manual'))

export function updateManual(ctx: Ctx, id: string, v: TaxEntryValues): void {
  const row = ownRow(ctx, id)
  if (row.book !== v.book) throw new RuleError('Un documento no cambia de libro: anúlelo y regístrelo en el otro.', 400, 'book_changed')
  inTx(ctx, (tx) => replaceEntry(tx, row, toValues(tx, v, row.glEntryId)))
}

export function voidManual(ctx: Ctx, id: string, kind: TaxVoidKind, reason: string): void {
  const row = ownRow(ctx, id)
  inTx(ctx, (tx) => voidRow(tx, row, kind, reason))
}

export type Classification = Partial<Pick<EntryValues, 'operationType' | 'costClass' | 'sector' | 'costType' | 'incomeType' | 'incomeCode'>>

// Completes what the annexes ask for, whatever module the entry came from.
export function classify(ctx: Ctx, ids: string[], c: Classification): number {
  return inTx(ctx, (tx) => {
    const rows = tx.db.select().from(e).where(and(eq(e.empresaId, tx.empresaId), eq(e.status, 'activo'), inArray(e.id, ids))).all()
    if (rows.length !== new Set(ids).size) throw new RuleError('Alguno de los documentos ya no existe o está anulado.', 409, 'not_found')
    for (const period of new Set(rows.map((r) => r.period))) periodsOf(tx).assertOpen(period, ['tax'])
    let changed = 0
    for (const row of rows) {
      const changes = changedFields(row, c)
      if (!Object.keys(changes).length) continue
      tx.db.update(e).set({ ...c, updatedAt: nowIso() }).where(eq(e.id, row.id)).run()
      auditIn(tx, 'clasificar', ENTITY, row.id, { changes })
      changed++
    }
    return changed
  })
}
