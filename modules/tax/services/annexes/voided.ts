import { DTE_CLASS, EXCLUDED_SUBJECT } from '@accounting/shared'
import { voidedEntries } from '../entries-read.js'
import { noDash } from './format.js'
import type { Annex } from './types.js'

// Documents the empresa issued and then voided or lost. Typing errors are not reported.
export const annexVoided: Annex = {
  id: 'anulados', label: 'Documentos anulados y extraviados', detail: 'Documentos propios anulados, invalidados o extraviados.',
  columns: [
    'Resolución', 'Clase', 'Desde preimpreso', 'Hasta preimpreso', 'Tipo', 'Detalle', 'Serie', 'Desde', 'Hasta', 'Código de generación',
  ],
  build(ctx, period) {
    const entries = voidedEntries(ctx, period).filter((r) => r.voidKind !== 'error'
      && (r.book.startsWith('ventas_') || r.documentTypeCode === EXCLUDED_SUBJECT))
    const rows = entries.map((r) => {
      if (r.documentClass === DTE_CLASS) {
        // The generation code keeps its dashes here: the manual asks for 36 characters.
        return [noDash(r.controlNo), '4', '0', '0', r.documentTypeCode, 'D', noDash(r.seal), '0', '0', r.generationCode ?? '']
      }
      const from = noDash(r.number)
      const to = noDash(r.numberTo ?? r.number)
      return [
        noDash(r.resolution), r.documentClass, from, to, r.documentTypeCode, r.voidKind === 'extraviado' ? 'X' : 'A',
        noDash(r.series), from, to, '',
      ]
    })
    return { rows, entries }
  },
}
