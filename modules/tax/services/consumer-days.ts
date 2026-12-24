import { DTE_CLASS } from '@accounting/shared'
import type { EntryRow } from './entries-read.js'

// Consumidor final is declared by day: one line per date, class, type and series
// with the first and the last document (the summary the old system stored).
export type ConsumerDay = { rows: EntryRow[]; first: EntryRow; last: EntryRow }

const orderKey = (r: EntryRow) => (r.documentClass === DTE_CLASS ? r.controlNo ?? r.number : r.number)
const compare = (a: EntryRow, b: EntryRow) => orderKey(a).localeCompare(orderKey(b), 'es', { numeric: true })

export function consumerDays(rows: EntryRow[], extraKey: (r: EntryRow) => string = () => ''): ConsumerDay[] {
  const groups = new Map<string, EntryRow[]>()
  for (const r of rows) {
    const printed = r.documentClass === DTE_CLASS ? '' : `${r.resolution ?? ''}|${r.series ?? ''}`
    const key = [r.documentDate, r.documentTypeCode, r.documentClass, printed, extraKey(r)].join('|')
    const list = groups.get(key)
    if (list) list.push(r)
    else groups.set(key, [r])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, list]) => {
    const sorted = [...list].sort(compare)
    return { rows: sorted, first: sorted[0]!, last: sorted[sorted.length - 1]! }
  })
}
