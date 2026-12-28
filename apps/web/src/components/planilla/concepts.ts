import type { PayConcept } from '@accounting/shared'

// Same rule as the API: what a person may type or schedule by hand.
export const typable = (c: PayConcept): boolean =>
  c.isActive && (c.systemKey === null || (c.kind === 'ingreso' && c.systemKey !== 'SUELDO'))
