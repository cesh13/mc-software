'use client'

import { useState } from 'react'
import { DTE_STATE_LABELS, DTE_STATES, DTE_TYPE_LABELS, DTE_TYPES, type DteRow } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { useWorkPeriod } from '@/lib/work-period'
import { lastDay } from '@/components/inventario/DocumentsScreen'
import { Button } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, rowClass, Table, Td, Th } from '@/components/ui/table'
import { DteBadge } from '@/components/ventas/DteBadge'
import { DteDialog } from './DteDialog'
import { GapsDialog } from './GapsDialog'
import { SetupNotice } from './SetupNotice'
import { DTE, type DteSetup } from './use-dte'

// Every electronic document and what Hacienda answered. "Pendientes" looks in every month.
export function DteScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [state, setState] = useState('')
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [gaps, setGaps] = useState(false)
  const setup = useApi<DteSetup>(`${DTE}/status`, {}, { enabled: can('dte.settings.view') })
  const pending = useApi<DteRow[]>(`${DTE}/documents`, { state: 'pendientes' }, { refetchInterval: 20_000 })
  const range = state === 'pendientes' ? {} : { from: `${period}-01`, to: lastDay(period) }
  const list = useApi<DteRow[]>(`${DTE}/documents`, { ...range, state: state || undefined, type: type || undefined }, { refetchInterval: 20_000 })
  const q = search.trim().toLowerCase()
  const rows = (list.data ?? []).filter((d) => !q || [d.controlNo, d.generationCode, d.receptorName].some((v) => v?.toLowerCase().includes(q)))
  const waiting = pending.data?.length ?? 0
  return (
    <div>
      <PageHeader title="Documentos electrónicos" subtitle={empresa.name} />
      <SetupNotice setup={setup.data} />
      {waiting > 0 && state !== 'pendientes' && (
        <div className="mb-3"><Alert kind="warning">
          {waiting === 1 ? 'Hay 1 documento que necesita atención.' : `Hay ${waiting} documentos que necesitan atención.`} <button className="underline" onClick={() => setState('pendientes')}>Verlos</button>
        </Alert></div>
      )}
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Mes"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Estado">
          <Select value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">Todos</option><option value="pendientes">Necesitan atención (todos los meses)</option>
            {DTE_STATES.map((s) => <option key={s} value={s}>{DTE_STATE_LABELS[s]}</option>)}
          </Select>
        </Field>
        <Field label="Tipo de documento"><Select value={type} onChange={(e) => setType(e.target.value)}><option value="">Todos</option>{DTE_TYPES.map((t) => <option key={t} value={t}>{DTE_TYPE_LABELS[t]}</option>)}</Select></Field>
        <Field label="Cliente, control o código"><Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
        <div className="pb-0.5"><Button onClick={() => setGaps(true)}>Revisar numeración</Button></div>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && !rows.length && <p className="py-6 text-sm text-gray-500">{state === 'pendientes' ? 'Todo está al día con Hacienda.' : 'No hay documentos con esos filtros.'}</p>}
      {rows.length > 0 && (
        <Table aria-label="Documentos electrónicos">
          <thead><tr><Th className="w-24">Fecha</Th><Th className="w-44">Tipo</Th><Th className="w-72">Número de control</Th><Th className="min-w-[11rem]">Cliente</Th><Th className="w-28 text-right">Total</Th><Th className="w-44">Estado</Th><Th className="w-32">Invalidar hasta</Th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.dteDocumentId} tabIndex={0} className={`${rowClass} cursor-pointer`} onClick={() => setOpen(d.dteDocumentId)} onKeyDown={(e) => e.key === 'Enter' && setOpen(d.dteDocumentId)}>
                <Td>{formatDate(d.issuedAt.slice(0, 10))}</Td><Td>{DTE_TYPE_LABELS[d.type]}</Td><Td className="whitespace-nowrap font-mono text-xs">{d.controlNo}</Td><Td>{d.receptorName ?? 'Consumidor final'}</Td>
                <MoneyTd value={d.total} showZero /><Td><DteBadge state={d.state} />{d.rejection && <span className="mt-0.5 block text-xs text-red-700">{d.rejection.message}</span>}</Td><Td>{formatDate(d.invalidateUntil)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {open && <DteDialog id={open} onClose={() => setOpen(null)} />}
      {gaps && <GapsDialog onClose={() => setGaps(false)} />}
    </div>
  )
}
