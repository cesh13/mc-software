'use client'

import { Fragment } from 'react'
import { isZeroMoney, type StatementIssue, type StatementReport } from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { cx } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { totalRowClass } from '../reports/ReportFrame'
import { columnLabel } from '../reports/export-docs-analysis'

const ISSUES: Record<StatementIssue, string> = {
  falta: 'No está en el formato',
  repetida: 'Se cuenta más de una vez',
  parcial: 'Se cuenta solo una parte',
  signo: 'Entra con el signo contrario',
}

// Body of the income statement when a format is chosen.
export function TemplateStatement({ data, detail }: { data: StatementReport; detail: boolean }) {
  const percents = data.lines.some((l) => l.percents.some((p) => p !== null))
  const span = 1 + data.columns.length * (percents ? 2 : 1)
  return (
    <div className="space-y-4">
      <Check data={data} />
      <Table className={data.columns.length > 4 ? 'text-xs' : undefined}>
        <thead>
          <tr>
            <Th>Concepto</Th>
            {data.columns.map((c, i) => (
              <Fragment key={i}>
                <Th className="text-right">{columnLabel(data, i)}</Th>
                {percents && <Th className="w-16 text-right">%</Th>}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l) => l.kind === 'titulo'
            ? <tr key={l.key}><Td colSpan={span} className="pt-3 font-bold">{l.label}</Td></tr>
            : (
              <Fragment key={l.key}>
                <tr className={l.kind === 'total' ? totalRowClass : rowClass}>
                  <Td className={cx('min-w-[13rem]', l.kind === 'cuentas' && detail && 'font-semibold')}>{l.label}</Td>
                  {l.amounts.map((a, i) => (
                    <Fragment key={i}>
                      <MoneyTd value={a} showZero bold={l.kind === 'total' || detail} />
                      {percents && <Td className="text-right tabular-nums text-gray-600">{l.percents[i] === null ? '—' : formatMoney(l.percents[i])}</Td>}
                    </Fragment>
                  ))}
                </tr>
                {detail && l.accounts.map((a) => (
                  <tr key={a.accountId} className={rowClass}>
                    <Td className="pl-8"><span className="mr-2 font-mono text-xs text-gray-500">{a.code}</span>{a.name}</Td>
                    {a.amounts.map((n, i) => (
                      <Fragment key={i}><MoneyTd value={n} />{percents && <Td />}</Fragment>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
        </tbody>
      </Table>
    </div>
  )
}

function Check({ data: { check } }: { data: StatementReport }) {
  if (isZeroMoney(check.difference) && !check.accounts.length) return null
  return (
    <div className="print:hidden">
      <Alert kind="warning">
        <p>
          {isZeroMoney(check.difference)
            ? 'El resultado coincide con la contabilidad, pero hay cuentas por revisar en el formato.'
            : `El resultado del formato es ${formatMoney(check.result)} y el de la contabilidad es ${formatMoney(check.ledgerResult)}. Diferencia: ${formatMoney(check.difference)}.`}
        </p>
        {check.accounts.length === 0 && (
          <p className="mt-1">Todas las cuentas de ingresos y gastos están en el formato. La diferencia viene de los inventarios que suma o resta.</p>
        )}
        {check.accounts.length > 0 && (
          <details className="mt-1" open={check.accounts.length <= 8}>
            <summary className="cursor-pointer">Cuentas por revisar ({check.accounts.length})</summary>
            <ul className="mt-1 list-disc pl-5">
              {check.accounts.map((a) => (
                <li key={a.code}>{a.code} - {a.name}: {formatMoney(a.amount)}. {ISSUES[a.issue]}.</li>
              ))}
            </ul>
          </details>
        )}
      </Alert>
    </div>
  )
}
