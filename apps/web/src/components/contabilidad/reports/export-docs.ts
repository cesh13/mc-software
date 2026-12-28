import {
  addMoney, periodLabel,
  type Account, type AccountLedger, type BalanceSheet, type EntryListItem, type IncomeStatement, type JournalReport,
  type ReportDoc, type ReportRow, type ReportSection, type StatementSection, type TrialBalance,
} from '@accounting/shared'

// What each accounting report exports to PDF and Excel: the same rows and
// totals its screen shows.

const money = (label: string, blankZero = true) => ({ label, kind: 'money' as const, blankZero })
const code = (label: string) => ({ label, kind: 'code' as const })
const total = (...cells: (string | null)[]): ReportRow => ({ cells, style: 'total' })
const tree = (level: number, isDetail: boolean) =>
  ({ indent: Math.min(20, Math.max(level - 1, 0)), style: isDetail ? ('normal' as const) : ('bold' as const) })

export const trialBalanceDoc = (d: TrialBalance, title: string, subtitle: string): ReportDoc => ({
  title, subtitle,
  sections: [{
    columns: [code('Código'), { label: 'Cuenta' }, money('Saldo anterior'), money('Cargos'), money('Abonos'), money('Saldo')],
    rows: [
      ...d.rows.map((r) => ({ cells: [r.code, r.name, r.previousBalance, r.debits, r.credits, r.balance], ...tree(r.level, r.isDetail) })),
      total('Total de cuentas de detalle', null, null, d.totals.debits, d.totals.credits, null),
    ],
  }],
})

export const journalDoc = (d: JournalReport, title: string, subtitle: string): ReportDoc => ({
  title, subtitle,
  // One table for the whole month: easier to filter in Excel, one heading per page in PDF.
  sections: [{
    columns: [code('Cuenta'), { label: 'Nombre' }, code('C. costo'), { label: 'Detalle' }, money('Cargo'), money('Abono')],
    rows: [
      ...d.entries.flatMap((e): ReportRow[] => [
        { cells: [`${e.entryTypeCode}-${e.number}   ${e.date.split('-').reverse().join('/')}   ${e.concept}`], style: 'bold' },
        ...e.lines.map((l) => ({ cells: [l.accountCode, l.accountName, l.costCenterCode, l.detail, l.debit, l.credit] })),
        { cells: ['Total de la partida', null, null, null, e.totals.debit, e.totals.credit], style: 'bold' },
      ]),
      total(`Totales del mes (${d.entries.length} partidas)`, null, null, null, d.totals.debit, d.totals.credit),
    ],
  }],
})

export const ledgerDoc = (d: AccountLedger, title: string, subtitle: string): ReportDoc => ({
  title, subtitle,
  sections: [{
    columns: [
      { label: 'Fecha', kind: 'date' }, code('Tipo'), code('Número'), { label: 'Detalle' }, money('Cargo'), money('Abono'), money('Saldo', false),
    ],
    rows: [
      { cells: ['Saldo anterior', null, null, null, null, null, d.openingBalance], style: 'bold' },
      ...d.movements.map((m) => ({
        cells: [m.date, m.entryTypeCode, m.number, [m.costCenterCode && `[${m.costCenterCode}]`, m.detail].filter(Boolean).join(' '), m.debit, m.credit, m.balance],
      })),
      total('Totales', null, null, null, d.totals.debits, d.totals.credits, null),
      total('Saldo final', null, null, null, null, null, d.closingBalance),
    ],
  }],
})

export const unbalancedDoc = (d: EntryListItem[], title: string, subtitle: string): ReportDoc => ({
  title, subtitle, orientation: 'portrait',
  sections: [{
    columns: [
      code('Tipo'), code('Número'), { label: 'Fecha', kind: 'date' }, { label: 'Concepto' },
      money('Cargos', false), money('Abonos', false), money('Diferencia', false), { label: 'Estado' },
    ],
    rows: d.map((e) => ({
      cells: [e.entryTypeCode, String(e.number), e.date, e.concept, e.totals.debit, e.totals.credit, e.totals.difference,
        e.status === 'borrador' ? 'Borrador' : 'Importada con diferencia'],
    })),
  }],
})

function statement(title: string, s: StatementSection, level: number | null, extra: ReportRow[] = []): ReportSection {
  return {
    title,
    columns: [code('Código'), { label: 'Cuenta' }, money('Saldo', false)],
    rows: [
      ...s.rows.filter((r) => level === null || r.level <= level)
        .map((r) => ({ cells: [r.code, r.name, r.balance], ...tree(r.level, r.isDetail) })),
      ...extra,
      total(`Total ${title}`, null, s.total),
    ],
  }
}

export function balanceSheetDoc(
  d: BalanceSheet, title: string, subtitle: string, level: number | null, signatures: { name: string; title: string }[] = [],
): ReportDoc {
  const result = addMoney(d.priorYearsResult, d.currentYearResult)
  const sections: ReportSection[] = [
    statement('Activo', d.activo, level),
    statement('Pasivo', d.pasivo, level),
    statement('Capital', d.capital, level),
    {
      title: 'Resultados',
      columns: [{ label: 'Concepto' }, money('Saldo', false)],
      rows: [
        { cells: ['Resultado de ejercicios anteriores', d.priorYearsResult] },
        { cells: ['Resultado del ejercicio', d.currentYearResult] },
        total('Total capital y resultados', addMoney(d.capital.total, result)),
        total('Total pasivo + capital + resultados', addMoney(d.pasivo.total, d.capital.total, result)),
      ],
    },
  ]
  if (d.orden.rows.length) sections.push(statement('Cuentas de orden', d.orden, level))
  if (d.contra.rows.length) sections.push(statement('Cuentas contra', d.contra, level))
  return {
    title, subtitle, sections,
    notes: [`Ejercicio fiscal ${d.fiscalYear.name}: ${periodLabel(d.fiscalYear.startPeriod)} a ${periodLabel(d.fiscalYear.endPeriod)}.`],
    signatures: signatures.filter((s) => s.name || s.title).map((s) => ({ name: s.name, role: s.title })),
  }
}

export const incomeStatementDoc = (d: IncomeStatement, title: string, subtitle: string, level: number | null): ReportDoc => ({
  title, subtitle,
  sections: [
    statement('Ingresos', d.ingresos, level),
    statement('Gastos', d.gastos, level),
    {
      title: 'Resultado',
      columns: [{ label: 'Concepto' }, money('Saldo', false)],
      rows: [total('Utilidad o pérdida del período', d.netResult)],
    },
  ],
})

export const catalogDoc = (rows: Account[], typeLabel: (a: Account) => string): ReportDoc => ({
  title: 'Catálogo de cuentas',
  sections: [{
    columns: [code('Código'), { label: 'Cuenta' }, { label: 'Tipo' }, { label: 'Nivel', kind: 'int' }, { label: 'De detalle' }, { label: 'Estado' }],
    rows: rows.map((a) => ({
      cells: [a.code, a.name, typeLabel(a), String(a.level), a.isDetail ? 'Sí' : 'No', a.isActive ? 'Activa' : 'Inactiva'],
      ...tree(a.level, a.isDetail),
    })),
  }],
})
