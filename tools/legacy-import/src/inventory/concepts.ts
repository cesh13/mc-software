import type { InvDirection, InvKind } from '@accounting/shared'

// Legacy CONCEPTO → movement type (docs/sistema/inventario-piloto.md §5). This is
// the only place to change when the open question on SV, ED, EC and II is
// answered (MS-5). A concept that is not here keeps its code and is 'otro'.
export type ConceptRule = { code?: string; kind: InvKind }

export const CONCEPT_RULES: Record<string, ConceptRule> = {
  II: { kind: 'inicial' },
  CO: { kind: 'compra' },
  EC: { kind: 'compra' },
  SV: { kind: 'venta' },
  AI: { kind: 'ajuste' },
  EA: { kind: 'ajuste' },
  SA: { kind: 'ajuste' },
  ED: { kind: 'otro' },
  NA: { kind: 'otro' },
  SC: { kind: 'otro' },
  PD: { kind: 'otro' },
  // The new catalog only admits letters, digits and . _ / - in a code.
  $M: { code: 'MM', kind: 'otro' },
}

// Transfers use sale or adjustment concepts in the legacy (INV 34); here they get their own type.
export const TRANSFER_TYPE = { code: 'TR', name: 'TRANSFERENCIA' }

const CODE_MAX = 3
const clean = (code: string) => code.replace(/[^A-Z0-9._/-]/g, '') || 'X'

export const ruleOf = (concept: string): Required<ConceptRule> => {
  const rule = CONCEPT_RULES[concept]
  return { code: rule?.code ?? clean(concept).slice(0, CODE_MAX), kind: rule?.kind ?? 'otro' }
}

// First free code: the wanted one, then with the direction's letter, then numbered.
export function freeCode(wanted: string, direction: InvDirection, taken: (code: string) => boolean): string {
  if (!taken(wanted)) return wanted
  const base = wanted.slice(0, CODE_MAX - 1)
  for (const tail of [direction === 'in' ? 'E' : direction === 'out' ? 'S' : 'T', ...'123456789']) {
    if (!taken(base + tail)) return base + tail
  }
  throw new Error(`No hay un código libre para el tipo de movimiento ${wanted}.`)
}
