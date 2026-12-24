'use client'

import { useEffect, useMemo, useState } from 'react'
import { isZeroMoney, periodLabel, reconcileTotals, REOPEN_REASON_MIN, ZERO, type Reconciliation } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { useWorkPeriod } from '@/lib/work-period'
import { BANK_API, useModuleMutation, useModuleQuery } from '@/components/modulo/use-module'
import { Button, cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { ExportButtons } from '@/components/ui/export-buttons'
import { Alert, Dialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useBankAccounts } from './CatalogScreens'
import { reconciliationDoc } from './export-docs'
import { SignedMoneyInput } from './SignedMoneyInput'

const URL = `${BANK_API}/reconciliation`

// Conciliación bancaria (legacy sbmcon): mark what the bank statement shows.
export function ReconciliationScreen() {
  const { empresa } = useEmpresa()
  const accounts = useBankAccounts(true)
  const [period, setPeriod] = useWorkPeriod()
  const [accountId, setAccountId] = useState('')
  const data = useModuleQuery<Reconciliation>(URL, { accountId, period }, !!accountId)
  const account = accounts.data?.find((a) => a.id === accountId)
  return (
    <div>
      <PageHeader title="Conciliación bancaria" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3 print:hidden">
        <Field label="Cuenta bancaria" className="w-96">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Elija…</option>
            {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.bankName} · {a.number} - {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
      </div>
      {!accountId && <p className="py-6 text-sm text-gray-500">Elija la cuenta que quiere conciliar.</p>}
      {data.isLoading && <Loading />}
      {data.error != null && <Alert>{errorMessage(data.error)}</Alert>}
      {data.data && account && <Sheet key={`${accountId}-${period}`} data={data.data} title={`${account.bankName} ${account.number} · ${periodLabel(period)}`} />}
    </div>
  )
}

function Sheet({ data, title }: { data: Reconciliation; title: string }) {
  const { can } = usePermissions()
  const [marked, setMarked] = useState(() => new Set<string>())
  const [h, setH] = useState({ statementBalance: ZERO, preparedBy: '', reviewedBy: '', approvedBy: '' })
  const [pendingOnly, setPendingOnly] = useState(false)
  const [reopening, setReopening] = useState<string | null>(null)
  // Follows the server: after saving, or when a movement was added elsewhere.
  useEffect(() => {
    setMarked(new Set(data.rows.filter((r) => r.marked).map((r) => r.documentId)))
    setH({ statementBalance: data.statementBalance, preparedBy: data.preparedBy ?? '', reviewedBy: data.reviewedBy ?? '', approvedBy: data.approvedBy ?? '' })
  }, [data])
  const rows = useMemo(() => data.rows.map((r) => ({ ...r, marked: marked.has(r.documentId) })), [data.rows, marked])
  const totals = reconcileTotals(data.bookBalance, h.statementBalance, rows)
  const key = { accountId: data.accountId, period: data.period }
  const save = useModuleMutation(() => apiFetch(URL, { method: 'PUT', json: { ...key, ...h, documentIds: [...marked] } }))
  const close = useModuleMutation(async () => {
    await apiFetch(URL, { method: 'PUT', json: { ...key, ...h, documentIds: [...marked] } })
    return apiFetch(`${URL}/close`, { json: key })
  })
  const reopen = useModuleMutation((reason: string) => apiFetch(`${URL}/reopen`, { json: { ...key, reason } }))
  const locked = data.status === 'closed' || !can('bnk.reconciliation.edit')
  const error = save.error ?? close.error
  const toggle = (id: string) => setMarked((cur) => {
    const next = new Set(cur)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const current = { ...data, ...h, ...totals, rows }
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <ActionToolbar actions={{ grabar: locked ? undefined : () => save.mutate(undefined), imprimir: openPrintPreview }} />
        <ExportButtons doc={() => reconciliationDoc(current, title)} />
        {!locked && can('bnk.reconciliation.close') && (
          <Button variant="primary" disabled={!isZeroMoney(totals.difference) || close.isPending} title="Se habilita cuando la diferencia es cero" onClick={() => close.mutate(undefined)}>Cerrar conciliación</Button>
        )}
        {data.status === 'closed' && can('bnk.reconciliation.close') && <Button onClick={() => setReopening('')}>Reabrir</Button>}
        {data.status === 'closed' && <span className="text-sm text-gray-600">Cerrada el {formatDate(data.closedAt)}</span>}
        <Checkbox label="Ver solo lo pendiente" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} />
      </div>
      {error != null && <div className="mb-3"><Alert>{errorMessage(error)}</Alert></div>}
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <div className="mb-3 grid gap-4 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Saldo según el banco" className="col-span-2"><SignedMoneyInput value={h.statementBalance} disabled={locked} onChange={(statementBalance) => setH({ ...h, statementBalance })} /></Field>
          <Field label="Preparado por"><Input value={h.preparedBy} disabled={locked} maxLength={60} onChange={(e) => setH({ ...h, preparedBy: e.target.value })} /></Field>
          <Field label="Revisado por"><Input value={h.reviewedBy} disabled={locked} maxLength={60} onChange={(e) => setH({ ...h, reviewedBy: e.target.value })} /></Field>
          <Field label="Autorizado por"><Input value={h.approvedBy} disabled={locked} maxLength={60} onChange={(e) => setH({ ...h, approvedBy: e.target.value })} /></Field>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 self-start rounded-md border border-gray-200 bg-white p-3 text-sm tabular-nums">
          <dt>Saldo según el banco</dt><dd className="text-right">{formatMoney(h.statementBalance)}</dd>
          <dt>Más: remesas y abonos que el banco no muestra</dt><dd className="text-right">{formatMoney(totals.outstandingIn)}</dd>
          <dt>Menos: cheques y cargos que el banco no muestra</dt><dd className="text-right">{formatMoney(totals.outstandingOut)}</dd>
          <dt>Saldo según libros</dt><dd className="text-right">{formatMoney(data.bookBalance)}</dd>
          <dt className="border-t pt-1 font-semibold">Diferencia</dt>
          <dd className={cx('border-t pt-1 text-right font-semibold', isZeroMoney(totals.difference) ? 'text-green-700' : 'text-red-700')}>{formatMoney(totals.difference)}</dd>
        </dl>
      </div>
      <Table aria-label="Movimientos por conciliar">
        <thead>
          <tr>
            <Th className="w-10" title="Aparece en el estado del banco">Banco</Th><Th className="w-24">Fecha</Th><Th className="w-16">Tipo</Th><Th className="w-24">Número</Th>
            <Th>Nombre o concepto</Th><Th className="w-28 text-right">Entra</Th><Th className="w-28 text-right">Sale</Th>
          </tr>
        </thead>
        <tbody>
          {rows.filter((r) => !pendingOnly || !r.marked).map((r) => (
            <tr key={r.documentId} className={cx(r.marked && 'bg-green-50')}>
              <Td><input type="checkbox" checked={r.marked} disabled={locked} aria-label={`${r.typeCode} ${r.number} aparece en el banco`} onChange={() => toggle(r.documentId)} /></Td>
              <Td>{formatDate(r.date)}</Td><Td className="font-mono text-xs">{r.typeCode}</Td><Td className="font-mono text-xs">{r.number}</Td>
              <Td>{r.payeeName ?? r.concept}</Td>
              <MoneyTd value={r.direction === 'in' ? r.amount : null} /><MoneyTd value={r.direction === 'out' ? r.amount : null} />
            </tr>
          ))}
          {!rows.length && <tr><Td colSpan={7} className="py-4 text-gray-500">No hay movimientos por conciliar.</Td></tr>}
        </tbody>
      </Table>
      {reopening !== null && (
        <Dialog open title="Reabrir conciliación" onClose={() => setReopening(null)} footer={
          <>
            <Button onClick={() => setReopening(null)}>Cancelar</Button>
            <Button variant="primary" disabled={reopening.trim().length < REOPEN_REASON_MIN || reopen.isPending}
              onClick={() => reopen.mutate(reopening, { onSuccess: () => setReopening(null) })}>Reabrir</Button>
          </>
        }>
          <Field label="Motivo para reabrir" hint={`Queda en la bitácora. Al menos ${REOPEN_REASON_MIN} caracteres.`}><Input autoFocus value={reopening} maxLength={200} onChange={(e) => setReopening(e.target.value)} /></Field>
          {reopen.error != null && <div className="mt-3"><Alert>{errorMessage(reopen.error)}</Alert></div>}
        </Dialog>
      )}
    </>
  )
}
