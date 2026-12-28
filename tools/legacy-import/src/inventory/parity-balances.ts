import { Decimal } from 'decimal.js'
import { toQty } from '@accounting/shared'
import { str, type Row } from '../contac/source.js'
import { dec } from './source.js'
import type { BalanceCheck } from './types.js'

export type ParityMovement = { item: string; warehouse: string; lot: string; period: string; qty: Decimal; value: Decimal }

type Spec = {
  movementKey: (m: ParityMovement) => string
  rowKey: (r: Row) => string
  quantity: string
  value?: string
}
type Step = { period: string; qty: Decimal; value: Decimal }

// Totals keep two decimals here and five there: cents add up over the years.
const VALUE_TOLERANCE = 1
const SAMPLES = 200

// Running balance at the end of `period`: last step at or before it.
function at(steps: Step[], period: string): Step | null {
  let lo = 0
  let hi = steps.length - 1
  let found: Step | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (steps[mid]!.period <= period) {
      found = steps[mid]!
      lo = mid + 1
    } else hi = mid - 1
  }
  return found
}

// Each stored month-end balance against the movements up to that month.
// `movements` must come in date order.
export function checkBalances(rows: Iterable<Row>, table: string, movements: ParityMovement[], spec: Spec): BalanceCheck {
  const steps = new Map<string, Step[]>()
  for (const m of movements) {
    const key = spec.movementKey(m)
    const list = steps.get(key) ?? []
    if (!list.length) steps.set(key, list)
    const last = list.at(-1)
    if (last?.period === m.period) {
      last.qty = last.qty.plus(m.qty)
      last.value = last.value.plus(m.value)
    } else {
      list.push({ period: m.period, qty: (last?.qty ?? new Decimal(0)).plus(m.qty), value: (last?.value ?? new Decimal(0)).plus(m.value) })
    }
  }
  const check: BalanceCheck = {
    table, rowsCompared: 0, quantityMismatches: 0, valueMismatches: spec.value ? 0 : null, latestMismatches: 0, samples: [],
  }
  const latest = new Map<string, { period: string; sample: string | null }>()
  for (const r of rows) {
    const period = str(r['salfec'])
    if (!/^\d{6}$/.test(period)) continue
    check.rowsCompared++
    const key = spec.rowKey(r)
    const here = at(steps.get(key) ?? [], period)
    const legacy = dec(r[spec.quantity])
    const computed = here?.qty ?? new Decimal(0)
    const differs = !legacy.equals(computed)
    if (differs) check.quantityMismatches++
    if (spec.value && dec(r[spec.value]).minus(here?.value ?? 0).abs().gt(VALUE_TOLERANCE)) check.valueMismatches!++
    if (period >= (latest.get(key)?.period ?? '')) {
      latest.set(key, { period, sample: differs ? `${key}, ${period}: ${toQty(legacy)} / ${toQty(computed)}` : null })
    }
  }
  for (const { sample } of latest.values()) {
    if (!sample) continue
    check.latestMismatches++
    if (check.samples.length < SAMPLES) check.samples.push(sample)
  }
  return check
}
