'use client'

import { useState } from 'react'
import { addMoney, compareMoney, nextFriday, type Quedan } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { todayIso } from '@/components/inventario/format'
import { AP_API, useModuleMutation, useModuleQuery } from '@/components/modulo/use-module'
import { VoidDialog } from '@/components/modulo/VoidDialog'
import { noSupplier, SupplierPicker } from '@/components/terceros/SupplierPicker'
import { cx } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useOpenDocuments } from './use-ap'

const URL = `${AP_API}/quedans`
type Mode = { kind: 'list' } | { kind: 'new' } | { kind: 'view'; id: string }

// Quedan: receipt for the supplier's documents, with the day they will be paid.
export function QuedanScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const [q, setQ] = useState('')
  const list = useModuleQuery<Quedan[]>(URL)
  if (mode.kind === 'new') return <Editor onClose={() => setMode({ kind: 'list' })} onSaved={(id) => setMode({ kind: 'view', id })} />
  if (mode.kind === 'view') return <View id={mode.id} onClose={() => setMode({ kind: 'list' })} onNew={() => setMode({ kind: 'new' })} />
  const text = q.trim().toLowerCase()
  const rows = (list.data ?? []).filter((x) => !text || `${x.number} ${x.partyCode} ${x.partyName}`.toLowerCase().includes(text))
  return (
    <div>
      <PageHeader title="Quedan" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{ agregar: can('ap.quedan.create') ? () => setMode({ kind: 'new' }) : undefined }} />
        <Field label="Buscar"><Input value={q} maxLength={60} placeholder="Número o proveedor" onChange={(e) => setQ(e.target.value)} /></Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && !rows.length && <p className="py-6 text-sm text-gray-500">No hay quedan.</p>}
      {rows.length > 0 && (
        <Table aria-label="Quedan">
          <thead><tr><Th className="w-28">Número</Th><Th className="w-28">Fecha</Th><Th>Proveedor</Th><Th className="w-32">Se paga el</Th><Th className="w-32 text-right">Total</Th><Th className="w-28">Estado</Th></tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer focus:bg-blue-50 focus:outline-none', x.status === 'voided' && 'text-gray-400')}
                onClick={() => setMode({ kind: 'view', id: x.id })} onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: x.id })}>
                <Td className="font-mono text-xs">{x.number}</Td><Td>{formatDate(x.date)}</Td><Td>{x.partyName}</Td><Td>{formatDate(x.payOn)}</Td><MoneyTd value={x.total} />
                <Td>{x.status === 'voided' ? 'Anulado' : x.documents.every((d) => compareMoney(d.balance, 0) <= 0) ? 'Pagado' : 'Pendiente'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  )
}

function Editor({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const [supplier, setSupplier] = useState(noSupplier)
  const [date, setDate] = useState(todayIso())
  const [payOn, setPayOn] = useState('')
  const [notes, setNotes] = useState('')
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const open = useOpenDocuments(supplier.party?.id)
  const save = useModuleMutation((json: unknown) => apiFetch<Quedan>(URL, { json }))
  // A document can be in one live quedan only.
  const docs = (open.data ?? []).filter((d) => !d.isNote && !d.quedanId)
  const picked = docs.filter((d) => chosen.has(d.id))
  function toggle(id: string) {
    const next = new Set(chosen)
    if (!next.delete(id)) next.add(id)
    setChosen(next)
    // Suggested day: the last due date of what is chosen, paid on a Friday.
    const due = docs.filter((d) => next.has(d.id)).map((d) => d.dueDate).sort().pop()
    if (due) setPayOn(nextFriday(due < date ? date : due))
  }
  const submit = () => save.mutate({ partyId: supplier.party?.id ?? '', date, payOn, notes, documentIds: picked.map((d) => d.id) }, { onSuccess: (x) => onSaved(x.id) })
  return (
    <div>
      <PageHeader title="Nuevo quedan" subtitle={empresa.name} />
      <div className="mb-3"><ActionToolbar actions={{ grabar: picked.length && !save.isPending ? submit : undefined, cancelar: onClose }} /></div>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Proveedor" className="col-span-2"><SupplierPicker value={supplier} onChange={(v) => { setSupplier(v); setChosen(new Set()) }} /></Field>
        <Field label="Fecha"><DateInput value={date} onChange={setDate} /></Field>
        <Field label="Se paga el"><DateInput value={payOn} onChange={setPayOn} /></Field>
        <Field label="Observaciones" className="col-span-2 lg:col-span-4"><Input value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
      {supplier.party && open.data && !docs.length && <p className="py-3 text-sm text-gray-500">No tiene comprobantes con saldo, o ya están en otro quedan.</p>}
      {docs.length > 0 && (
        <Table aria-label="Comprobantes del proveedor">
          <thead><tr><Th className="w-10" /><Th className="w-20">Tipo</Th><Th>Número</Th><Th className="w-28">Fecha</Th><Th className="w-28">Vence</Th><Th className="w-32 text-right">Saldo</Th></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <Td><input type="checkbox" checked={chosen.has(d.id)} aria-label={`Incluir ${d.number}`} onChange={() => toggle(d.id)} /></Td>
                <Td className="font-mono text-xs">{d.typeCode}</Td><Td>{d.number}</Td><Td>{formatDate(d.issueDate)}</Td><Td>{formatDate(d.dueDate)}</Td><MoneyTd value={d.balance} />
              </tr>
            ))}
            <tr><Td colSpan={5} className="text-right font-semibold">Total del quedan</Td><Td className="text-right font-semibold tabular-nums">{formatMoney(addMoney(...picked.map((d) => d.balance)))}</Td></tr>
          </tbody>
        </Table>
      )}
      {(save.error ?? open.error) != null && <div className="mt-3"><Alert>{errorMessage(save.error ?? open.error)}</Alert></div>}
    </div>
  )
}

function View({ id, onClose, onNew }: { id: string; onClose: () => void; onNew: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const data = useModuleQuery<Quedan>(`${URL}/${id}`)
  const [voiding, setVoiding] = useState(false)
  const x = data.data
  return (
    <div className="max-w-3xl">
      <div className="print:hidden"><PageHeader title={x ? `Quedan ${x.number}` : 'Quedan'} subtitle={x?.status === 'voided' ? 'ANULADO' : empresa.name} /></div>
      <div className="mb-3">
        <ActionToolbar shortcuts={!voiding} actions={{
          agregar: can('ap.quedan.create') ? onNew : undefined, anular: x?.status === 'open' && can('ap.quedan.void') ? () => setVoiding(true) : undefined,
          cancelar: onClose, imprimir: openPrintPreview,
        }} />
      </div>
      {data.isLoading && <Loading />}
      {data.error != null && <Alert>{errorMessage(data.error)}</Alert>}
      {x && (
        <article className="rounded-md border border-gray-300 bg-white p-6 text-sm">
          <header className="mb-4 flex items-start justify-between">
            <div><h2 className="text-base font-semibold">{empresa.name}</h2><p>QUEDAN{x.status === 'voided' && ' (ANULADO)'}</p></div>
            <p className="text-right font-mono">N.º {x.number}<br />{formatDate(x.date)}</p>
          </header>
          <p className="mb-3">Recibimos de <strong>{x.partyName}</strong> los siguientes documentos para revisión y pago:</p>
          <Table aria-label="Documentos del quedan">
            <thead><tr><Th className="w-20">Tipo</Th><Th>Número</Th><Th className="w-32">Fecha</Th><Th className="w-32 text-right">Valor</Th></tr></thead>
            <tbody>
              {x.documents.map((d) => <tr key={d.id}><Td>{d.typeCode}</Td><Td>{d.number}</Td><Td>{formatDate(d.issueDate)}</Td><MoneyTd value={d.total} /></tr>)}
              <tr><Td colSpan={3} className="text-right font-semibold">Total</Td><MoneyTd value={x.total} bold /></tr>
            </tbody>
          </Table>
          <p className="mt-4">Fecha de pago: <strong>{formatDate(x.payOn)}</strong></p>
          {x.notes && <p className="mt-1">{x.notes}</p>}
          <div className="mt-14 grid grid-cols-2 gap-10 text-center text-xs"><p className="border-t border-gray-500 pt-1">Recibido por</p><p className="border-t border-gray-500 pt-1">Entregado por</p></div>
        </article>
      )}
      {voiding && x && <VoidDialog url={`${URL}/${id}/void`} label={`quedan ${x.number}`} onClose={() => setVoiding(false)} explain="Los comprobantes quedan libres para otro quedan. No cambia ningún saldo." />}
    </div>
  )
}
