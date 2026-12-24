'use client'

import { useState } from 'react'
import { addMoney, type ApDocumentSummary, type ProvisionBatch } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { todayIso } from '@/components/inventario/format'
import { SectionTitle } from '@/components/modulo/detail'
import { AP_API, useModuleMutation, useModuleQuery } from '@/components/modulo/use-module'
import { VoidDialog } from '@/components/modulo/VoidDialog'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { AP_DOCS } from './use-ap'

const URL = `${AP_API}/provisions`

// Generar provisión (legacy cpppro01): one entry for the chosen documents.
export function ProvisionScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const pending = useModuleQuery<ApDocumentSummary[]>(AP_DOCS, { view: 'unposted' })
  const batches = useModuleQuery<ProvisionBatch[]>(URL)
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const [upTo, setUpTo] = useState('')
  const [h, setH] = useState({ date: todayIso(), concept: '', mode: '' })
  const [voiding, setVoiding] = useState<ProvisionBatch | null>(null)
  const rows = (pending.data ?? []).filter((d) => !upTo || d.receivedDate <= upTo)
  const chosen = rows.filter((d) => !skipped.has(d.id))
  const create = useModuleMutation(() => apiFetch(URL, { json: { documentIds: chosen.map((d) => d.id), date: h.date, concept: h.concept, mode: h.mode || undefined } }))
  const toggle = (id: string) => setSkipped((cur) => {
    const next = new Set(cur)
    if (!next.delete(id)) next.add(id)
    return next
  })
  return (
    <div>
      <PageHeader title="Generar provisión" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Recibidos hasta"><DateInput value={upTo} onChange={setUpTo} /></Field>
        <Field label="Fecha de la partida"><DateInput value={h.date} onChange={(date) => setH({ ...h, date })} /></Field>
        <Field label="Concepto" className="w-72"><Input value={h.concept} maxLength={120} placeholder="Provisión de compras" onChange={(e) => setH({ ...h, concept: e.target.value })} /></Field>
        <Field label="Partida">
          <Select value={h.mode} onChange={(e) => setH({ ...h, mode: e.target.value })}>
            <option value="">Según configuración</option><option value="lote">Una para todos</option><option value="documento">Una por comprobante</option>
          </Select>
        </Field>
        {can('ap.provision.create') && <Button variant="primary" disabled={!chosen.length || !h.date || create.isPending} onClick={() => create.mutate(undefined)}>Generar provisión</Button>}
      </div>
      {create.error != null && <div className="mb-3"><Alert>{errorMessage(create.error)}</Alert></div>}
      {create.isSuccess && <div className="mb-3"><Alert kind="success">Provisión generada. La partida ya está en Contabilidad.</Alert></div>}
      <SectionTitle>Comprobantes sin provisionar</SectionTitle>
      {pending.isLoading && <Loading />}
      {pending.error != null && <Alert>{errorMessage(pending.error)}</Alert>}
      {pending.data && !rows.length && <p className="py-3 text-sm text-gray-500">No hay comprobantes pendientes de provisionar.</p>}
      {rows.length > 0 && (
        <Table aria-label="Comprobantes sin provisionar">
          <thead><tr><Th className="w-10" /><Th className="w-28">Recibido</Th><Th className="w-20">Tipo</Th><Th className="w-32">Número</Th><Th>Proveedor</Th><Th className="w-32 text-right">Total</Th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <Td><input type="checkbox" checked={!skipped.has(d.id)} aria-label={`Incluir ${d.number}`} onChange={() => toggle(d.id)} /></Td>
                <Td>{formatDate(d.receivedDate)}</Td><Td className="font-mono text-xs">{d.typeCode}</Td><Td className="font-mono text-xs">{d.number}</Td><Td>{d.partyName}</Td><MoneyTd value={d.total} />
              </tr>
            ))}
            <tr><Td colSpan={5} className="text-right font-semibold">{chosen.length} elegidos</Td><Td className="text-right font-semibold tabular-nums">{formatMoney(addMoney(...chosen.map((d) => d.total)))}</Td></tr>
          </tbody>
        </Table>
      )}
      {!!batches.data?.length && (
        <>
          <SectionTitle>Provisiones generadas</SectionTitle>
          <Table aria-label="Provisiones generadas">
            <thead><tr><Th className="w-28">Número</Th><Th className="w-28">Fecha</Th><Th>Concepto</Th><Th className="w-28 text-right">Comprobantes</Th><Th className="w-32 text-right">Total</Th><Th className="w-40">Partida</Th><Th className="w-24" /></tr></thead>
            <tbody>
              {batches.data.map((b) => (
                <tr key={b.id} className={b.status === 'voided' ? 'text-gray-400' : ''}>
                  <Td className="font-mono text-xs">{b.number}</Td><Td>{formatDate(b.date)}</Td><Td>{b.concept}</Td><Td className="text-right">{b.documents}</Td><MoneyTd value={b.total} />
                  <Td>{b.entry ? `${b.entry.number} (${b.entry.period})` : ''}</Td>
                  <Td>{b.status === 'voided' ? 'Anulada' : can('ap.provision.void') && <Button size="sm" onClick={() => setVoiding(b)}>Anular</Button>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
      {voiding && <VoidDialog url={`${URL}/${voiding.id}/void`} label={`provisión ${voiding.number}`} onClose={() => setVoiding(null)}
        explain="Se deja sin efecto la partida y sus comprobantes vuelven a quedar sin provisionar, listos para corregirse." />}
    </div>
  )
}
