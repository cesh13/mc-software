import { dmy, docOf, idPair, withholdingDoc } from './format.js'
import type { Annex, AnnexBuild } from './types.js'
import { advanceBase, missingVoucher, select, taxableOf } from './withholdings.js'

// Annexes 9 to 12: what the empresa collected from others and has to pay over.
const SUBJECT = ['NIT del sujeto', 'Fecha', 'Tipo', 'Resolución', 'Serie', 'Número', 'Monto sujeto']

export const annex9: Annex = {
  id: '9', label: 'Anexo 9 · Percepción 1 % que usted hizo', detail: 'Casilla 169. Solo si la empresa es gran contribuyente.',
  columns: [...SUBJECT, 'Percepción', 'DUI del sujeto', 'Anexo'],
  build(ctx, period): AnnexBuild {
    const entries = select(ctx, 'ventas_contribuyente', period, 'vatPerceived')
    return {
      entries,
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = docOf(r)
        return [
          id.nit, dmy(r.documentDate), r.documentTypeCode, d.resolution, d.series, d.number, taxableOf(r), r.vatPerceived, id.dui, '9',
        ]
      }),
    }
  },
}

export const annex10: Annex = {
  id: '10', label: 'Anexo 10 · Retención 1 % que usted hizo', detail: 'Casilla 170. Solo si la empresa es gran contribuyente.',
  columns: [...SUBJECT, 'Retención', 'DUI del sujeto', 'Anexo'],
  build(ctx, period): AnnexBuild {
    const entries = select(ctx, 'compras', period, 'vatWithheld')
    return {
      entries, issues: missingVoucher(entries),
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = withholdingDoc(r)
        return [id.nit, d.date, '07', d.resolution, d.series, d.number, taxableOf(r), r.vatWithheld, id.dui, '10']
      }),
    }
  },
}

export const annex11: Annex = {
  id: '11', label: 'Anexo 11 · Anticipo a cuenta 2 % que usted cobró', detail: 'Solo si la empresa es agente de percepción del anticipo.',
  columns: [...SUBJECT.filter((c) => c !== 'Tipo'), 'Anticipo', 'DUI del sujeto', 'Anexo'],
  build(ctx, period): AnnexBuild {
    const entries = select(ctx, 'ventas_contribuyente', period, 'vatAdvance')
    return {
      entries,
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = docOf(r)
        return [id.nit, dmy(r.documentDate), d.resolution, d.series, d.number, advanceBase(ctx, r), r.vatAdvance, id.dui, '11']
      }),
    }
  },
}

export const annex12: Annex = {
  id: '12', label: 'Anexo 12 · Retención 13 % que usted hizo', detail: 'Compras en las que retuvo todo el IVA.',
  // Series goes before resolution here: the manual inverts them in this annex.
  columns: ['NIT del sujeto', 'Fecha', 'Tipo', 'Serie', 'Resolución', 'Número', 'Monto sujeto', 'Retención', 'DUI del sujeto', 'Anexo'],
  build(ctx, period): AnnexBuild {
    const entries = select(ctx, 'compras', period, 'vatWithheldFull')
    return {
      entries, issues: missingVoucher(entries),
      rows: entries.map((r) => {
        const id = idPair(r)
        const d = withholdingDoc(r)
        return [id.nit, d.date, '07', d.series, d.resolution, d.number, taxableOf(r), r.vatWithheldFull, id.dui, '12']
      }),
    }
  },
}
