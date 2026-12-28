import { MONTH_NAMES, type BookReport, type BookRow, type IncomeReportRow, type ReportDoc, type TaxSummary } from '@accounting/shared'
import type { Signer } from './BookScreen'

const money = (label: string) => ({ label, kind: 'money' as const, blankZero: true })
export const idOf = (r: BookRow) => r.nrc ?? r.idNumber ?? ''

// The usual columns always print; the others only when they carry something.
const ALWAYS = ['exemptInternal', 'taxableInternal', 'vatInternal', 'exempt', 'taxable', 'vat', 'gross', 'exports', 'total']
export const columnsOf = (b: BookReport, rows: BookRow[]) =>
  b.columns.filter((c) => ALWAYS.includes(c.key) || rows.some((r) => !/^-?0*\.?0*$/.test(r.amounts[c.key] ?? '')))

export function bookDoc(b: BookReport, rows: BookRow[], title: string, subtitle: string, signers: Signer[], partials: boolean): ReportDoc {
  const consumer = b.book === 'ventas_consumidor'
  const columns = columnsOf(b, rows)
  const lead = consumer
    ? [{ label: 'Corr.' }, { label: 'Fecha', kind: 'date' as const }, { label: 'Del', kind: 'code' as const }, { label: 'Al', kind: 'code' as const }]
    : [{ label: 'Corr.' }, { label: 'Fecha', kind: 'date' as const }, { label: 'Comprobante', kind: 'code' as const },
      { label: 'Registro', kind: 'code' as const }, { label: b.book === 'compras' ? 'Nombre del proveedor' : 'Nombre del cliente' }]
  const line = (label: string, amounts: Record<string, string>, style: 'bold' | 'total') =>
    ({ cells: [label, ...lead.slice(1).map(() => null), ...columns.map((c) => amounts[c.key] ?? null)], style })
  const v = b.consumerVat
  return {
    title, subtitle, orientation: 'landscape',
    sections: [
      {
        columns: [...lead, ...columns.map((c) => money(c.label))],
        rows: [
          ...rows.map((r, n) => ({
            cells: [
              String(n + 1), r.date,
              ...(consumer ? [r.number, r.numberTo ?? r.number] : [`${b.book === 'compras' ? `${r.prefix} ` : ''}${r.number}`, idOf(r), r.name]),
              ...columns.map((c) => r.amounts[c.key] ?? null),
            ],
          })),
          ...(partials ? [...b.groups.map((g) => line(`Parcial de ${g.label.toLowerCase()}`, g.totals, 'bold')), line('Totales', b.totals, 'total')] : []),
        ],
      },
      ...(v && partials ? [{
        title: 'Cálculo del débito fiscal de consumidor final', columns: [{ label: 'Concepto' }, money('Monto')],
        rows: [
          { cells: ['Total de venta gravada', v.gross] }, { cells: ['Ventas netas gravadas', v.net] },
          { cells: [`Débito fiscal (${v.vatRate} %)`, v.vat], style: 'total' as const },
        ],
      }] : []),
    ],
    signatures: signers.map((s) => ({ name: s.name, role: s.title })),
  }
}

export const summaryDoc = (s: TaxSummary, title: string, subtitle: string): ReportDoc => ({
  title, subtitle,
  sections: [
    {
      columns: [{ label: 'Concepto' }, { label: 'Monto', kind: 'money' }],
      rows: [...s.lines.map((l) => ({ cells: [l.label, l.amount] })), { cells: ['IVA estimado del mes', s.estimated], style: 'total' }],
    },
    ...(s.gl.length ? [{
      title: 'Comparación con contabilidad',
      columns: [{ label: 'Cuenta' }, { label: 'Libros', kind: 'money' as const }, { label: 'Contabilidad', kind: 'money' as const }, { label: 'Diferencia', kind: 'money' as const }],
      rows: s.gl.map((g) => ({ cells: [g.label, g.book, g.ledger, g.difference] })),
    }] : []),
  ],
  notes: ['Cálculo informativo: no incluye remanentes de meses anteriores ni proporcionalidad.'],
})

export const incomeDoc = (rows: IncomeReportRow[], codeName: (c: string | null) => string, title: string, subtitle: string): ReportDoc => ({
  title, subtitle, orientation: 'landscape',
  sections: [{
    columns: [
      { label: 'Nombre' }, { label: 'NIT o DUI', kind: 'code' }, { label: 'Código de ingreso' }, money('Monto sujeto'), money('Retenido'),
      ...MONTH_NAMES.map((m) => money(m.slice(0, 3))),
    ],
    rows: rows.map((r) => ({ cells: [r.name, r.nit ?? r.dui, codeName(r.incomeCode), r.base, r.withheld, ...r.monthsWithheld] })),
  }],
})
