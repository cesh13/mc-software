'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMoney, MONTH_NAMES, periodLabel, type BudgetRow } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { useWorkPeriod } from '@/lib/work-period'
import { Button, cx } from '@/components/ui/button'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { ExportButtons } from '@/components/ui/export-buttons'
import { MoneyTd, Table, Td, Th, rowClass, selectedRowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { budgetDoc } from '../reports/export-docs-analysis'
import { PrintHeader, totalRowClass } from '../reports/ReportFrame'
import { BudgetCopyDialog } from './BudgetCopyDialog'
import { BudgetRowDialog } from './BudgetRowDialog'
import { useBudget, useBudgetMutations, yearPeriod } from './use-budget'

export const budgetKey = (r: Pick<BudgetRow, 'accountId' | 'costCenterId'>) => `${r.accountId}|${r.costCenterId ?? ''}`
type Open = { kind: 'add' } | { kind: 'edit' | 'clear'; row: BudgetRow } | { kind: 'copy' } | null

// Mantenimiento de presupuestos: twelve amounts per account and cost center.
export function BudgetScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [work] = useWorkPeriod()
  const [year, setYear] = useState(Number(work.slice(0, 4)))
  const period = yearPeriod(year)
  const { data, isLoading, error } = useBudget(period)
  const { saveRow } = useBudgetMutations()
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<Open>(null)
  const manage = can('gl.budget.manage')
  const row = data?.rows.find((r) => budgetKey(r) === selected) ?? null
  const sumOf = (type: string) => (data?.rows ?? []).filter((r) => r.type === type)
  const title = 'Presupuesto por cuenta y centro de costo'

  return (
    <div>
      <PrintHeader title={title} range={data?.fiscalYear.name} />
      <PageHeader
        title={title}
        subtitle={data ? `${empresa.name} · ${data.fiscalYear.name} (${periodLabel(data.fiscalYear.startPeriod)} a ${periodLabel(data.fiscalYear.endPeriod)})` : empresa.name}
        actions={
          <>
            {manage && <Button onClick={() => setOpen({ kind: 'copy' })}>Copiar de otro año</Button>}
            {can('gl.report.export') && <ExportButtons doc={data?.rows.length ? () => budgetDoc(data, title) : null} />}
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <div className="flex items-center gap-1" role="group" aria-label="Ejercicio">
          <Button size="sm" aria-label="Año anterior" onClick={() => setYear(year - 1)}><ChevronLeft size={14} /></Button>
          <span className="w-14 text-center text-sm font-semibold tabular-nums">{year}</span>
          <Button size="sm" aria-label="Año siguiente" onClick={() => setYear(year + 1)}><ChevronRight size={14} /></Button>
        </div>
        <ActionToolbar
          shortcuts={open === null}
          actions={{
            agregar: manage && data ? () => setOpen({ kind: 'add' }) : undefined,
            modificar: manage && row ? () => setOpen({ kind: 'edit', row }) : undefined,
            eliminar: manage && row ? () => {
              saveRow.reset()
              setOpen({ kind: 'clear', row })
            } : undefined,
            imprimir: data?.rows.length ? openPrintPreview : undefined,
          }}
        />
      </div>
      {isLoading && <Loading />}
      {!!error && <Alert>{errorMessage(error)}</Alert>}
      {data && data.rows.length === 0 && (
        <p className="rounded-md border border-dashed border-gray-300 bg-white px-4 py-10 text-center text-sm text-gray-500">
          {data.fiscalYear.name} no tiene presupuesto. Use Agregar para escribirlo cuenta por cuenta, o “Copiar de otro año” para partir del presupuesto o de lo real de otro ejercicio.
        </p>
      )}
      {data && data.rows.length > 0 && (
        <Table className="text-xs">
          <thead>
            <tr>
              <Th>Cuenta</Th><Th>C.C.</Th>
              {data.periods.map((p) => <Th key={p} className="text-right" title={periodLabel(p)}>{MONTH_NAMES[Number(p.slice(5)) - 1].slice(0, 3)}</Th>)}
              <Th className="text-right">Total</Th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => {
              const key = budgetKey(r)
              return (
                <tr
                  key={key}
                  tabIndex={0}
                  aria-selected={key === selected}
                  className={cx(rowClass, 'cursor-default', key === selected && selectedRowClass)}
                  onClick={() => setSelected(key)}
                  onFocus={() => setSelected(key)}
                  onDoubleClick={() => manage && setOpen({ kind: 'edit', row: r })}
                  onKeyDown={(e) => e.key === 'Enter' && manage && setOpen({ kind: 'edit', row: r })}
                >
                  <Td className="min-w-[14rem]"><span className="mr-2 font-mono text-gray-500">{r.code}</span>{r.name}</Td>
                  <Td className="font-mono" title={r.costCenterName ?? undefined}>{r.costCenterCode}</Td>
                  {r.months.map((m, i) => <MoneyTd key={i} value={m} />)}
                  <MoneyTd value={r.total} bold />
                </tr>
              )
            })}
            {(['ingresos', 'gastos'] as const).filter((t) => sumOf(t).length).map((t) => (
              <tr key={t} className={totalRowClass}>
                <Td colSpan={2}>Total {t}</Td>
                {data.periods.map((p, i) => <MoneyTd key={p} value={addMoney(...sumOf(t).map((r) => r.months[i]))} bold showZero />)}
                <MoneyTd value={addMoney(...sumOf(t).map((r) => r.total))} bold showZero />
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {data && (open?.kind === 'add' || open?.kind === 'edit') && (
        <BudgetRowDialog
          key={open.kind === 'edit' ? budgetKey(open.row) : 'add'}
          budget={data}
          period={period}
          row={open.kind === 'edit' ? open.row : null}
          onClose={() => setOpen(null)}
          onSaved={(key) => {
            setSelected(key)
            setOpen(null)
          }}
        />
      )}
      {open?.kind === 'copy' && <BudgetCopyDialog year={year} hasBudget={!!data?.rows.length} onClose={() => setOpen(null)} />}
      <ConfirmDialog
        open={open?.kind === 'clear'}
        danger
        title="Eliminar presupuesto de la cuenta"
        confirmLabel="Eliminar"
        message={
          <>
            {open?.kind === 'clear' && `¿Desea dejar en cero el presupuesto de ${open.row.code} - ${open.row.name}${open.row.costCenterCode ? ` (${open.row.costCenterCode})` : ''}? Los montos anteriores quedan en la bitácora.`}
            {saveRow.error && <span className="mt-2 block text-red-700">{errorMessage(saveRow.error)}</span>}
          </>
        }
        onClose={() => setOpen(null)}
        onConfirm={() => {
          if (open?.kind !== 'clear') return
          const { accountId, costCenterId, months } = open.row
          saveRow.mutate({ period, accountId, costCenterId, months: months.map(() => '0.00') }, { onSuccess: () => setOpen(null) })
        }}
      />
    </div>
  )
}
