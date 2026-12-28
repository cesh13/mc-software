'use client'

import { periodLabel, type TaxSummary } from '@accounting/shared'
import { useWorkPeriod } from '@/lib/work-period'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ReportShell } from '@/components/inventario/ReportShell'
import { summaryDoc } from './export-docs'
import { RatesNotice } from './RatesNotice'
import { useTaxQuery } from './use-tax'

const TITLE = 'Resumen de IVA del mes'

export function SummaryScreen() {
  const [period, setPeriod] = useWorkPeriod()
  const q = useTaxQuery<TaxSummary>('/summary', { period })
  const s = q.data
  return (
    <ReportShell title={TITLE} subtitle={periodLabel(period)} loading={q.isLoading} error={q.error} empty={!s}
      exportDoc={s ? () => summaryDoc(s, TITLE, periodLabel(period)) : null}
      filters={<Field label="Mes de trabajo"><PeriodInput value={period} onChange={setPeriod} /></Field>}>
      {s && (
        <div className="flex max-w-3xl flex-col gap-4">
          <RatesNotice />
          <Table aria-label="Resumen">
            <thead><tr><Th>Concepto</Th><Th className="w-40 text-right">Monto</Th></tr></thead>
            <tbody>
              {s.lines.map((l) => <tr key={l.key}><Td>{l.label}</Td><MoneyTd value={l.amount} showZero /></tr>)}
              <tr className="bg-gray-100">
                <Td className="font-semibold">{s.estimated.startsWith('-') ? 'IVA estimado a favor de la empresa' : 'IVA estimado a pagar'}</Td>
                <MoneyTd value={s.estimated.replace('-', '')} bold showZero />
              </tr>
            </tbody>
          </Table>
          <Alert kind="info">Es una guía para preparar la declaración. No incluye remanentes de meses anteriores ni proporcionalidad del crédito fiscal.</Alert>
          {s.gl.length > 0 && (
            <Table aria-label="Comparación con contabilidad">
              <thead>
                <tr><Th>Comparación con contabilidad</Th><Th className="w-32 text-right">Libros</Th><Th className="w-32 text-right">Contabilidad</Th><Th className="w-32 text-right">Diferencia</Th></tr>
              </thead>
              <tbody>
                {s.gl.map((g) => (
                  <tr key={g.label}><Td>{g.label}</Td><MoneyTd value={g.book} showZero /><MoneyTd value={g.ledger} showZero /><MoneyTd value={g.difference} bold showZero /></tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      )}
    </ReportShell>
  )
}
