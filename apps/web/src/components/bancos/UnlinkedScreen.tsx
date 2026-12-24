'use client'

import { useState } from 'react'
import { GL_SOURCE_LABELS, isZeroMoney, lastDayOfPeriod, type UnlinkedLine } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useWorkPeriod } from '@/lib/work-period'
import { BANK_API, useModuleMutation, useModuleQuery } from '@/components/modulo/use-module'
import { Button } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Dialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { useBankAccounts, useTransactionTypes } from './CatalogScreens'

// Entries on a bank's ledger account that no bank document explains
// (legacy "Contabilidad no ligada a Bancos"), and how to register them.
export function UnlinkedScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const accounts = useBankAccounts(true)
  const [period, setPeriod] = useWorkPeriod()
  const [accountId, setAccountId] = useState('')
  const [line, setLine] = useState<UnlinkedLine | null>(null)
  const list = useModuleQuery<UnlinkedLine[]>(`${BANK_API}/reports/unlinked`, { accountId, from: `${period}-01`, to: lastDayOfPeriod(period) }, !!accountId)
  return (
    <div>
      <PageHeader title="Movimientos sin documento" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Cuenta bancaria" className="w-96">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Elija…</option>
            {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.bankName} · {a.number} - {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {!accountId && <p className="py-6 text-sm text-gray-500">Elija la cuenta bancaria.</p>}
      {list.data?.length === 0 && <Alert kind="success">Todo lo que hay en contabilidad de esta cuenta tiene su documento en Bancos.</Alert>}
      {!!list.data?.length && (
        <Table aria-label="Movimientos sin documento">
          <thead><tr><Th className="w-24">Fecha</Th><Th className="w-32">Partida</Th><Th>Concepto</Th><Th>Detalle</Th><Th className="w-32">Hecha en</Th><Th className="w-28 text-right">Entra</Th><Th className="w-28 text-right">Sale</Th><Th className="w-28" /></tr></thead>
          <tbody>
            {list.data.map((l) => (
              <tr key={l.lineId}>
                <Td>{formatDate(l.date)}</Td><Td className="font-mono text-xs">{l.entryTypeCode} {l.number}</Td><Td>{l.concept}</Td><Td>{l.detail}</Td>
                <Td>{(GL_SOURCE_LABELS as Record<string, string>)[l.source] ?? l.source}</Td><MoneyTd value={l.in} /><MoneyTd value={l.out} />
                <Td>{can('bnk.document.link') && <Button size="sm" onClick={() => setLine(l)}>Registrar</Button>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {line && <LinkDialog key={line.lineId} accountId={accountId} line={line} onClose={() => setLine(null)} />}
    </div>
  )
}

function LinkDialog({ accountId, line, onClose }: { accountId: string; line: UnlinkedLine; onClose: () => void }) {
  const incoming = isZeroMoney(line.out)
  const types = useTransactionTypes()
  const [v, setV] = useState({ typeId: '', number: '', payeeName: '' })
  const save = useModuleMutation(() => apiFetch(`${BANK_API}/documents/link`, { json: { accountId, lineId: line.lineId, ...v, number: v.number.trim() || undefined } }))
  return (
    <Dialog open title="Registrar en Bancos" onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancelar (Esc)</Button>
        <Button variant="primary" disabled={!v.typeId || save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>Registrar</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">{incoming ? 'Entrada' : 'Salida'} de {formatMoney(incoming ? line.in : line.out)} del {formatDate(line.date)}. Se crea solo el documento bancario: la partida ya existe y no cambia.</p>
        <Field label="Operación">
          <Select autoFocus value={v.typeId} onChange={(e) => setV({ ...v, typeId: e.target.value })}>
            <option value="">Elija…</option>
            {(types.data ?? []).filter((t) => (t.direction === 'in') === incoming).map((t) => <option key={t.id} value={t.id}>{t.code} - {t.name}</option>)}
          </Select>
        </Field>
        <Field label="Número"><Input value={v.number} maxLength={20} placeholder="Automático" onChange={(e) => setV({ ...v, number: e.target.value })} /></Field>
        <Field label="A nombre de"><Input value={v.payeeName} maxLength={100} onChange={(e) => setV({ ...v, payeeName: e.target.value })} /></Field>
        {save.error != null && <Alert>{errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  )
}
