'use client'

import { useState } from 'react'
import { AP_VIEWS, AP_VIEW_LABELS, addMoney, compareMoney, lastDayOfPeriod, type ApDocument, type ApDocumentSummary, type ApView } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useDebounced } from '@/lib/use-debounced'
import { useWorkPeriod } from '@/lib/work-period'
import { todayIso } from '@/components/inventario/format'
import { useModuleQuery } from '@/components/modulo/use-module'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { ExportButtons } from '@/components/ui/export-buttons'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { DocumentEditor } from './DocumentEditor'
import { DocumentView } from './DocumentView'
import { documentsDoc } from './export-docs'
import { AP_DOCS, useDocumentTypes } from './use-ap'

type Mode = { kind: 'list' } | { kind: 'edit'; doc: ApDocument | null } | { kind: 'view'; id: string }

// Ingreso de comprobantes de compra (legacy cppmov01).
export function DocumentsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [view, setView] = useState<ApView>('all')
  const [typeId, setTypeId] = useState('')
  const [q, setQ] = useState('')
  const [everyMonth, setEveryMonth] = useState(false)
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const types = useDocumentTypes(true)
  const docs = useModuleQuery<ApDocumentSummary[]>(AP_DOCS, {
    ...(everyMonth ? {} : { from: `${period}-01`, to: lastDayOfPeriod(period) }), view, typeId, q: useDebounced(q.trim()),
  })
  if (mode.kind === 'edit') {
    return <DocumentEditor doc={mode.doc} onClose={() => setMode(mode.doc ? { kind: 'view', id: mode.doc.id } : { kind: 'list' })}
      onSaved={(id) => setMode({ kind: 'view', id })} />
  }
  if (mode.kind === 'view') {
    return <DocumentView key={mode.id} id={mode.id} onClose={() => setMode({ kind: 'list' })} onEdit={(doc) => setMode({ kind: 'edit', doc })}
      onNew={() => setMode({ kind: 'edit', doc: null })} />
  }
  const rows = docs.data ?? []
  const today = todayIso()
  const live = rows.filter((d) => d.status === 'open')
  const signed = (k: 'total' | 'balance') => addMoney(...live.filter((d) => k === 'total' ? !d.isNote : true).map((d) => d[k]))
  return (
    <div>
      <PageHeader title="Comprobantes de compra" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{ agregar: can('ap.document.create') ? () => setMode({ kind: 'edit', doc: null }) : undefined }} />
        <ExportButtons doc={rows.length ? () => documentsDoc(rows, everyMonth ? 'Todos los meses' : `Recibidos del ${formatDate(`${period}-01`)} al ${formatDate(lastDayOfPeriod(period))}`) : null} />
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Mostrar">
          <Select value={view} onChange={(e) => setView(e.target.value as ApView)}>{AP_VIEWS.map((v) => <option key={v} value={v}>{AP_VIEW_LABELS[v]}</option>)}</Select>
        </Field>
        <Field label="Tipo">
          <Select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            <option value="">Todos</option>
            {(types.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} - {t.name}</option>)}
          </Select>
        </Field>
        <Field label="Buscar"><Input value={q} maxLength={60} placeholder="Número, proveedor, orden" onChange={(e) => setQ(e.target.value)} /></Field>
        <Checkbox label="En todos los meses" checked={everyMonth} onChange={(e) => setEveryMonth(e.target.checked)} />
      </div>
      {docs.isLoading && <Loading />}
      {docs.error != null && <Alert>{errorMessage(docs.error)}</Alert>}
      {types.data?.length === 0 && <Alert kind="info">Para empezar, registre los tipos de comprobante y llene la Configuración de Cuentas por pagar.</Alert>}
      {docs.data && !rows.length && <p className="py-6 text-sm text-gray-500">No hay comprobantes con esos filtros.</p>}
      {rows.length > 0 && (
        <Table aria-label="Comprobantes">
          <thead>
            <tr>
              <Th className="w-24">Recibido</Th><Th className="w-16">Tipo</Th><Th className="w-32">Número</Th><Th>Proveedor</Th><Th className="w-24">Vence</Th>
              <Th className="w-28 text-right">Total</Th><Th className="w-28 text-right">Abonos</Th><Th className="w-28 text-right">Saldo</Th><Th className="w-32">Estado</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer focus:bg-blue-50 focus:outline-none', d.status === 'voided' && 'text-gray-400')}
                onClick={() => setMode({ kind: 'view', id: d.id })} onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: d.id })}>
                <Td>{formatDate(d.receivedDate)}</Td><Td className="font-mono text-xs">{d.typeCode}</Td><Td className="font-mono text-xs">{d.number}</Td><Td>{d.partyName}</Td>
                <Td className={cx(isOverdue(d, today) && 'text-red-700')}>{formatDate(d.dueDate)}</Td>
                <MoneyTd value={d.total} /><MoneyTd value={d.paid} /><MoneyTd value={d.balance} bold /><Td>{statusOf(d, today)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {rows.length > 0 && <p className="mt-2 text-right text-sm tabular-nums">Comprobantes {formatMoney(signed('total'))} · Saldo por pagar <strong>{formatMoney(signed('balance'))}</strong></p>}
    </div>
  )
}

const isOverdue = (d: ApDocumentSummary, today: string) => d.status === 'open' && compareMoney(d.balance, 0) > 0 && d.dueDate < today

export function statusOf(d: ApDocumentSummary, today: string): string {
  if (d.status === 'voided') return d.reversedOn ? `Anulado el ${formatDate(d.reversedOn)}` : 'Anulado'
  if (!d.posted) return 'Sin provisionar'
  if (d.isNote) return `Aplicada a ${d.appliesToNumber ?? ''}`
  if (compareMoney(d.balance, 0) === 0) return 'Cancelado'
  return isOverdue(d, today) ? 'Vencido' : 'Pendiente'
}
