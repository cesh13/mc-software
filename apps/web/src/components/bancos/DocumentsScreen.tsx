'use client'

import { useState } from 'react'
import { BNK_TYPE_KINDS, BNK_TYPE_KIND_LABELS, lastDayOfPeriod, type BankDocument, type BankDocumentSummary } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useDebounced } from '@/lib/use-debounced'
import { useWorkPeriod } from '@/lib/work-period'
import { BANK_API, useModuleQuery } from '@/components/modulo/use-module'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useBankAccounts } from './CatalogScreens'
import { DocumentEditor } from './DocumentEditor'
import { DocumentView } from './DocumentView'

type Mode = { kind: 'list' } | { kind: 'edit'; doc: BankDocument | null } | { kind: 'view'; id: string }

// Emisión de documentos: cheques, remesas, notas y transferencias (legacy sbmdoc01).
export function DocumentsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [accountId, setAccountId] = useState('')
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const [everyMonth, setEveryMonth] = useState(false)
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const accounts = useBankAccounts(true)
  const docs = useModuleQuery<BankDocumentSummary[]>(`${BANK_API}/documents`, {
    ...(everyMonth ? {} : { from: `${period}-01`, to: lastDayOfPeriod(period) }), accountId, kind, q: useDebounced(q.trim()),
  })

  if (mode.kind === 'edit') {
    return <DocumentEditor doc={mode.doc} defaultAccountId={accountId}
      onClose={() => setMode(mode.doc ? { kind: 'view', id: mode.doc.id } : { kind: 'list' })} onSaved={(id) => setMode({ kind: 'view', id })} />
  }
  if (mode.kind === 'view') {
    return <DocumentView id={mode.id} onClose={() => setMode({ kind: 'list' })} onEdit={(doc) => setMode({ kind: 'edit', doc })}
      onNew={() => setMode({ kind: 'edit', doc: null })} />
  }
  const rows = docs.data ?? []
  return (
    <div>
      <PageHeader title="Emisión de documentos" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{ agregar: can('bnk.document.create') ? () => setMode({ kind: 'edit', doc: null }) : undefined }} />
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Cuenta bancaria">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Todas</option>
            {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.number} - {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Clase">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Todas</option>
            {BNK_TYPE_KINDS.map((k) => <option key={k} value={k}>{BNK_TYPE_KIND_LABELS[k]}</option>)}
          </Select>
        </Field>
        <Field label="Buscar"><Input value={q} maxLength={60} placeholder="Número, nombre o concepto" onChange={(e) => setQ(e.target.value)} /></Field>
        <Checkbox label="En todos los meses" checked={everyMonth} onChange={(e) => setEveryMonth(e.target.checked)} />
      </div>
      {docs.isLoading && <Loading />}
      {docs.error != null && <Alert>{errorMessage(docs.error)}</Alert>}
      {accounts.data?.length === 0 && <Alert kind="info">Para empezar, registre los bancos, las cuentas bancarias y los tipos de movimiento en el menú de Bancos.</Alert>}
      {docs.data && !rows.length && <p className="py-6 text-sm text-gray-500">No hay documentos con esos filtros.</p>}
      {rows.length > 0 && (
        <Table aria-label="Documentos">
          <thead>
            <tr>
              <Th className="w-24">Fecha</Th><Th className="w-32">Cuenta</Th><Th className="w-16">Tipo</Th><Th className="w-24">Número</Th>
              <Th>A nombre de</Th><Th>Concepto</Th><Th className="w-28 text-right">Entra</Th><Th className="w-28 text-right">Sale</Th><Th className="w-28">Estado</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer focus:bg-blue-50 focus:outline-none', d.status === 'voided' && 'text-gray-400')}
                onClick={() => setMode({ kind: 'view', id: d.id })} onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: d.id })}>
                <Td>{formatDate(d.date)}</Td>
                <Td className="font-mono text-xs">{d.accountNumber}{d.destAccountNumber && ` → ${d.destAccountNumber}`}</Td>
                <Td className="font-mono text-xs">{d.typeCode}</Td><Td className="font-mono text-xs">{d.number}</Td>
                <Td>{d.payeeName ?? d.partyName ?? ''}</Td><Td>{d.concept}</Td>
                <Td className="text-right tabular-nums">{d.direction === 'in' ? formatMoney(d.amount) : ''}</Td>
                <Td className="text-right tabular-nums">{d.direction === 'out' ? formatMoney(d.amount) : ''}</Td>
                <Td>{statusOf(d)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  )
}

export function statusOf(d: BankDocumentSummary): string {
  if (d.status === 'voided') return d.reversedOn ? `Anulado el ${formatDate(d.reversedOn)}` : 'Anulado'
  return d.reconciled ? 'Conciliado' : 'Vigente'
}
