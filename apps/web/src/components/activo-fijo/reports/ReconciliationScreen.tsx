'use client'

import { useState } from 'react'
import { isZeroMoney, type FaReconciliation } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'
import { ReportShell } from '@/components/inventario/ReportShell'
import { todayIso } from '@/components/inventario/format'
import { DateInput } from '@/components/ui/date-input'
import { Alert } from '@/components/ui/feedback'
import { Field } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { KIND_LABELS, reconciliationDoc } from '../export-docs'
import { useFaReport } from '../use-fixed-assets'

const TITLE = 'Conciliación con contabilidad'

// The module against the ledger, account by account. The old system had no such report.
export function ReconciliationScreen() {
  const [at, setAt] = useState(todayIso())
  const report = useFaReport<FaReconciliation>('reconciliation', { at }, !!at)
  const r = report.data
  const subtitle = `Al ${formatDate(at)}`
  const differs = r?.rows.some((x) => !isZeroMoney(x.difference))
  return (
    <ReportShell
      title={TITLE} subtitle={subtitle} loading={report.isLoading} error={report.error} empty={!r || (!r.rows.length && !r.withoutAccount.length)}
      exportDoc={r ? () => reconciliationDoc(r, TITLE, subtitle) : null}
      filters={<Field label="Al"><DateInput value={at} onChange={setAt} /></Field>}
    >
      {r && (
        <div className="flex max-w-5xl flex-col gap-3">
          {differs
            ? <Alert kind="warning">Hay cuentas que no cuadran. Revise partidas hechas a mano en esas cuentas, retiros o ventas sin su partida y activos que cambiaron de cuenta.</Alert>
            : r.rows.length > 0 && <Alert kind="success">Activo fijo y Contabilidad cuadran en todas las cuentas.</Alert>}
          {r.withoutAccount.map((x) => (
            <Alert key={x.kind} kind="warning">{KIND_LABELS[x.kind]} sin cuenta contable: {x.count} registros por {formatMoney(x.amount)}.</Alert>
          ))}
          <Table aria-label={TITLE}>
            <thead>
              <tr>
                <Th className="w-32">Cuenta</Th><Th>Nombre</Th><Th className="w-48">Concepto</Th>
                <Th className="w-32 text-right">Activo fijo</Th><Th className="w-32 text-right">Contabilidad</Th><Th className="w-32 text-right">Diferencia</Th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((x) => {
                const off = !isZeroMoney(x.difference)
                return (
                  <tr key={`${x.kind}-${x.accountId}`}>
                    <Td className="font-mono text-xs">{x.accountCode}</Td><Td>{x.accountName}</Td><Td>{KIND_LABELS[x.kind]}</Td>
                    <MoneyTd value={x.module} showZero /><MoneyTd value={x.ledger} showZero /><MoneyTd value={x.difference} showZero bold={off} className={off ? 'bg-amber-100' : undefined} />
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </div>
      )}
    </ReportShell>
  )
}
