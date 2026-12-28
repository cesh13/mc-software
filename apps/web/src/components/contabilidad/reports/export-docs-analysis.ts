import {
  ACCOUNT_TYPE_LABELS, addMoney, MONTH_NAMES, periodLabel,
  type AmountHit, type Budget, type BudgetAmounts, type BudgetReport, type ComparativeAmounts, type ComparativeReport,
  type CostCenterBalances, type ReportDoc, type ReportRow, type StatementReport,
} from '@accounting/shared'

// PDF and Excel documents of the analysis reports: income statement formats,
// comparative reports, cost centers, budget and the search by amount.

const money = (label: string, blankZero = true) => ({ label, kind: 'money' as const, blankZero })
const code = (label: string) => ({ label, kind: 'code' as const })
const total = (...cells: (string | null)[]): ReportRow => ({ cells, style: 'total' })
const tree = (r: { level: number; isDetail: boolean }) =>
  ({ indent: Math.min(20, Math.max(r.level - 1, 0)), style: r.isDetail ? ('normal' as const) : ('bold' as const) })
const upTo = <T extends { level: number }>(rows: T[], level: number | null) => (level === null ? rows : rows.filter((r) => r.level <= level))

const rangeLabel = (r: { from: string | null; to: string }) =>
  r.from && r.from !== r.to ? `${periodLabel(r.from)} a ${periodLabel(r.to)}` : periodLabel(r.to)

// Heading of a column: the whole range closes the month by month view as "Total".
export const columnLabel = (d: StatementReport, i: number): string => {
  const c = d.columns[i]
  return i > 0 && i === d.columns.length - 1 && c.from === d.columns[0].from ? 'Total' : rangeLabel(c)
}

export function statementDoc(d: StatementReport, title: string, subtitle: string, detail: boolean): ReportDoc {
  const percents = d.lines.some((l) => l.percents.some((p) => p !== null))
  const spread = (amounts: (string | null)[], pct: (string | null)[]) => amounts.flatMap((a, i) => (percents ? [a, pct[i] ?? null] : [a]))
  const rows = d.lines.flatMap((l): ReportRow[] => {
    if (l.kind === 'titulo') return [{ cells: [l.label], style: 'bold' }]
    return [
      { cells: [l.label, ...spread(l.amounts, l.percents)], style: l.kind === 'total' ? 'total' : 'normal' },
      ...(detail ? l.accounts.map((a) => ({ cells: [`${a.code}  ${a.name}`, ...spread(a.amounts, [])], indent: 2, style: 'muted' as const })) : []),
    ]
  })
  return {
    title, subtitle,
    sections: [{
      columns: [{ label: 'Concepto' }, ...d.columns.flatMap((_, i) => (percents ? [money(columnLabel(d, i), false), money('%', false)] : [money(columnLabel(d, i), false)]))],
      rows,
    }],
  }
}

export function comparativeDoc(d: ComparativeReport, title: string, subtitle: string, level: number | null): ReportDoc {
  const amounts = (a: ComparativeAmounts) => [a.current, a.base, a.change, a.changePct]
  const heads = [money(rangeLabel(d.current)), money(rangeLabel(d.base)), money('Variación'), money('%', false)]
  return {
    title, subtitle,
    sections: [
      ...d.sections.map((s) => ({
        title: s.title,
        columns: [code('Código'), { label: 'Cuenta' }, ...heads],
        rows: [
          ...upTo(s.rows, level).map((r) => ({ cells: [r.code, r.name, ...amounts(r)], ...tree(r) })),
          ...(s.total ? [total(`Total ${s.title.toLowerCase()}`, null, ...amounts(s.total))] : []),
        ],
      })),
      ...(d.summary.length
        ? [{ title: 'Resumen', columns: [{ label: 'Concepto' }, ...heads], rows: d.summary.map((l) => ({ cells: [l.label, ...amounts(l)], style: 'bold' as const })) }]
        : []),
    ],
  }
}

// `shown` = indexes of the centers on screen; the total goes only when all are.
export function costCenterDoc(d: CostCenterBalances, title: string, subtitle: string, rows: CostCenterBalances['rows'], shown: number[]): ReportDoc {
  const all = shown.length === d.centers.length
  return {
    title, subtitle,
    sections: [{
      columns: [code('Código'), { label: 'Cuenta' }, ...shown.map((i) => money(`${d.centers[i].code} ${d.centers[i].name}`)), ...(all ? [money('Total')] : [])],
      rows: [
        ...rows.map((r) => ({ cells: [r.code, r.name, ...shown.map((i) => r.amounts[i]), ...(all ? [r.total] : [])], ...tree(r) })),
        total('Ingresos menos gastos', null, ...shown.map((i) => d.results[i]), ...(all ? [d.totalResult] : [])),
      ],
    }],
    notes: ['Solo incluye los movimientos que llevan centro de costo.'],
  }
}

export function budgetDoc(d: Budget, title: string): ReportDoc {
  const totals = (['ingresos', 'gastos'] as const).flatMap((type) => {
    const rows = d.rows.filter((r) => r.type === type)
    return rows.length
      ? [total(`Total ${type}`, null, null, ...d.periods.map((_, i) => addMoney(...rows.map((r) => r.months[i]))), addMoney(...rows.map((r) => r.total)))]
      : []
  })
  return {
    title, subtitle: d.fiscalYear.name,
    sections: [{
      columns: [code('Código'), { label: 'Cuenta' }, code('C. costo'), ...d.periods.map((p) => money(MONTH_NAMES[Number(p.slice(5)) - 1].slice(0, 3))), money('Total')],
      rows: [...d.rows.map((r) => ({ cells: [r.code, r.name, r.costCenterCode, ...r.months, r.total] })), ...totals],
    }],
  }
}

export function budgetReportDoc(
  d: BudgetReport, title: string, subtitle: string, o: { byGroup: boolean; level: number | null; onlyBudgeted: boolean },
): ReportDoc {
  const amounts = (a: BudgetAmounts) => [a.budget, a.actual, a.variance, a.executedPct, a.annual]
  const heads = [money('Presupuesto'), money('Real'), money('Variación'), money('Ejecutado %', false), money('Presup. del año')]
  const keep = (r: BudgetAmounts) => !o.onlyBudgeted || r.annual !== '0.00'
  return {
    title, subtitle,
    sections: [
      ...(o.byGroup
        ? [{
            columns: [code('Código'), { label: 'Agrupación' }, { label: 'Tipo' }, ...heads],
            rows: d.groups.filter(keep).map((g) => ({ cells: [g.code, g.name, ACCOUNT_TYPE_LABELS[g.type], ...amounts(g)] })),
          }]
        : d.sections.map((s) => ({
            title: ACCOUNT_TYPE_LABELS[s.type],
            columns: [code('Código'), { label: 'Cuenta' }, ...heads],
            rows: [
              ...upTo(s.rows, o.level).filter(keep).map((r) => ({ cells: [r.code, r.name, ...amounts(r)], ...tree(r) })),
              total(`Total ${ACCOUNT_TYPE_LABELS[s.type].toLowerCase()}`, null, ...amounts(s.total)),
            ],
          }))),
      { title: 'Resultado', columns: [{ label: 'Concepto' }, ...heads], rows: [total('Ingresos menos gastos', ...amounts(d.result))] },
    ],
    notes: ['Variación = real menos presupuesto. La partida de cierre anual no se incluye.'],
  }
}

export const amountHitsDoc = (hits: AmountHit[], byLine: boolean, subtitle: string): ReportDoc => ({
  title: 'Consulta de montos', subtitle,
  sections: [{
    columns: [
      { label: 'Fecha', kind: 'date' }, code('Tipo'), code('Número'),
      ...(byLine ? [code('Cuenta'), { label: 'Nombre' }, code('C. costo')] : []),
      { label: byLine ? 'Detalle' : 'Concepto' }, money('Cargo'), money('Abono'), { label: 'Estado' },
    ],
    rows: hits.map((h) => ({
      cells: [
        h.date, h.entryTypeCode, h.number,
        ...(byLine ? [h.accountCode, h.accountName, h.costCenterCode] : []),
        h.detail ?? h.concept, h.debit, h.credit, !h.isActive ? 'Anulada' : h.status === 'aplicada' ? 'Aplicada' : 'Borrador',
      ],
      style: h.isActive ? ('normal' as const) : ('muted' as const),
    })),
  }],
})
