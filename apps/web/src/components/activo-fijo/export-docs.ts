import {
  FA_GROUP_LABELS, periodLabel, type FaDepreciationReport, type FaReconciliation, type FaRegister, type FaRun, type FaSchedule, type ReportDoc,
} from '@accounting/shared'
import { yearsText } from './format'
import { byAsset } from './reports/by-asset'

// What each fixed-asset report exports: the same rows and totals its screen shows.

const code = (label: string) => ({ label, kind: 'code' as const })
const money = (label: string) => ({ label, kind: 'money' as const })
const date = (label: string) => ({ label, kind: 'date' as const })
const text = (label: string) => ({ label })
const blanks = (n: number): null[] => Array.from({ length: n }, () => null)

// Legacy column order; the grouping column is left out because it is the group's title.
export function listingDoc(r: FaRegister, title: string, subtitle: string): ReportDoc {
  return {
    title, subtitle: `${subtitle} · Por ${FA_GROUP_LABELS[r.groupBy].toLowerCase()}`, orientation: 'landscape',
    sections: [{
      columns: [
        code('Código'), text('Nombre'), text('Modelo'), text('Serie'), text('Clasificación'), text('Área'), text('Responsable'),
        date('Fecha de compra'), code('C. costo'), code('Cta. activo'), code('Cta. depre.'), code('Cta. gasto'), money('Valor de compra'),
      ],
      rows: [
        ...r.groups.flatMap((g) => [
          { cells: [g.label, ...blanks(12)], style: 'bold' as const },
          ...g.rows.map((x) => ({
            cells: [
              x.code, x.name, x.model, x.serial, x.categoryName, x.locationName, x.custodianName, x.acquisitionDate, x.costCenterCode,
              x.assetAccountCode, x.accumAccountCode, x.expenseAccountCode, x.cost,
            ],
          })),
          { cells: [`Total ${g.label} (${g.totals.count})`, ...blanks(11), g.totals.cost], style: 'bold' as const },
        ]),
        { cells: [`Total general (${r.totals.count})`, ...blanks(11), r.totals.cost], style: 'total' as const },
      ],
    }],
  }
}

export function summaryDoc(r: FaRegister, title: string, subtitle: string): ReportDoc {
  const total = (label: string, t: FaRegister['totals'], style: 'bold' | 'total') => ({
    cells: [`${label} (${t.count})`, null, null, t.cost, t.salvage, t.depreciable, null, t.accumulated, t.bookValue], style,
  })
  return {
    title, subtitle: `${subtitle} · Por ${FA_GROUP_LABELS[r.groupBy].toLowerCase()}`, orientation: 'landscape',
    sections: [{
      columns: [
        code('Código'), text('Nombre'), date('Fecha de compra'), money('Valor de compra'), money('Valor residual'), money('Valor a depreciar'),
        text('Vida útil (años)'), money('Depreciación acumulada'), money('Valor en libros'),
      ],
      rows: [
        ...r.groups.flatMap((g) => [
          { cells: [g.label, ...blanks(8)], style: 'bold' as const },
          ...g.rows.map((x) => ({
            cells: [x.code, x.name, x.acquisitionDate, x.cost, x.salvage, x.depreciable, x.isDepreciable ? yearsText(x.lifeMonths) : 'No se deprecia', x.accumulated, x.bookValue],
          })),
          total(`Total ${g.label}`, g.totals, 'bold'),
        ]),
        total('Total general', r.totals, 'total'),
      ],
    }],
  }
}

export function depreciationDoc(r: FaDepreciationReport, title: string, subtitle: string, detailed: boolean): ReportDoc {
  if (!detailed) {
    return {
      title, subtitle,
      sections: [{
        columns: [code('Código'), text('Nombre'), text('Clasificación'), { label: 'Cuotas', kind: 'int' }, money('Valor')],
        rows: [
          ...byAsset(r.rows).map((x) => ({ cells: [x.code, x.name, x.category, String(x.installments), x.total] })),
          { cells: ['Total general', ...blanks(3), r.total], style: 'total' as const },
        ],
      }],
    }
  }
  return {
    title, subtitle, orientation: 'landscape',
    sections: [{
      columns: [code('Código'), text('Nombre'), date('Fecha'), code('Partida'), code('Cuenta de cargo'), code('Cuenta de abono'), money('Valor')],
      rows: [
        ...r.rows.map((x) => ({ cells: [x.assetCode, x.assetName, x.date, x.entryLabel, x.expenseAccountCode, x.accumAccountCode, x.amount] })),
        { cells: ['Total general', ...blanks(5), r.total], style: 'total' as const },
      ],
    }],
  }
}

export const KIND_LABELS = { activo: 'Valor de los activos', depreciacion: 'Depreciación acumulada' } as const

export const reconciliationDoc = (r: FaReconciliation, title: string, subtitle: string): ReportDoc => ({
  title, subtitle,
  sections: [{
    columns: [code('Cuenta'), text('Nombre'), text('Concepto'), money('Activo fijo'), money('Contabilidad'), money('Diferencia')],
    rows: r.rows.map((x) => ({ cells: [x.accountCode, x.accountName, KIND_LABELS[x.kind], x.module, x.ledger, x.difference] })),
    note: r.withoutAccount.length
      ? r.withoutAccount.map((x) => `${KIND_LABELS[x.kind]} sin cuenta: ${x.count} registros por ${x.amount}.`).join(' ')
      : undefined,
  }],
})

export const runDoc = (r: FaRun): ReportDoc => ({
  title: `Depreciación de ${periodLabel(r.period)}`,
  subtitle: [r.status === 'anulada' ? 'ANULADA' : null, r.entryLabel && `Partida ${r.entryLabel}`].filter(Boolean).join(' · ') || undefined,
  sections: [{
    columns: [code('Código'), text('Nombre'), { label: 'Cuota', kind: 'int' }, code('Cta. de cargo'), code('Cta. de abono'), code('C. costo'), money('Valor')],
    rows: [
      ...r.lines.map((l) => ({ cells: [l.assetCode, l.assetName, String(l.installmentNo), l.expenseAccountCode, l.accumAccountCode, l.costCenterCode, l.amount] })),
      { cells: ['Total', ...blanks(5), r.total], style: 'total' as const },
    ],
  }],
})

export const scheduleDoc = (s: FaSchedule): ReportDoc => ({
  title: 'Depreciación del activo', subtitle: `${s.asset.code} - ${s.asset.name}`,
  sections: [{
    columns: [{ label: 'Cuota', kind: 'int' }, text('Mes'), text('Partida'), money('Valor'), money('Acumulada'), money('En libros')],
    rows: s.rows.map((r) => ({
      cells: [String(r.installmentNo), periodLabel(r.period), r.posted ? r.entryLabel ?? 'Aplicada' : 'Pendiente', r.amount, r.accumulated, r.bookValue],
      style: r.posted ? ('normal' as const) : ('muted' as const),
    })),
  }],
})
