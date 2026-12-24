'use client'

import { useMemo, useState } from 'react'
import { COST_CLASSES, COST_SECTORS, COST_TYPES, PURCHASE_OPERATION_TYPES, taxDocumentType } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useWorkPeriod } from '@/lib/work-period'
import { Button, cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass, selectedRowClass } from '@/components/ui/table'
import { TAX_API, useEntries, useTaxMutation } from './use-tax'

const FIELDS = [
  { key: 'operationType', label: 'Tipo de operación', options: PURCHASE_OPERATION_TYPES },
  { key: 'costClass', label: 'Clasificación', options: COST_CLASSES },
  { key: 'sector', label: 'Sector', options: COST_SECTORS },
  { key: 'costType', label: 'Tipo de costo/gasto', options: COST_TYPES },
] as const

// Purchases Hacienda would reject for lack of classification, many at a time.
export function ClassifyScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [onlyPending, setOnlyPending] = useState(true)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [values, setValues] = useState<Record<string, string>>({})
  const list = useEntries('compras', period, false)
  const run = useTaxMutation((v: { ids: string[] } & Record<string, unknown>) =>
    apiFetch<{ changed: number }>(`${TAX_API}/entries/classify`, { json: v }))
  const rows = useMemo(() => {
    const text = query.trim().toLowerCase()
    return (list.data ?? []).filter((e) => (!onlyPending || !e.costClass || !e.sector || !e.costType)
      && (!text || [e.partyName, e.partyNrc, e.number].some((v) => v?.toLowerCase().includes(text))))
  }, [list.data, onlyPending, query])
  const ids = rows.filter((r) => picked.has(r.id)).map((r) => r.id)
  const chosen = Object.fromEntries(Object.entries(values).filter(([, v]) => v))
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  const apply = async () => {
    try { await run.mutateAsync({ ids, ...chosen }); setPicked(new Set()) } catch { /* shown below */ }
  }
  return (
    <div>
      <PageHeader title="Clasificar compras" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Mes de trabajo"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Buscar" className="w-64"><Input value={query} placeholder="Proveedor, NRC o número" onChange={(e) => setQuery(e.target.value)} /></Field>
        <Checkbox label="Solo las pendientes" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />
      </div>
      {can('tax.entry.update') && (
        <div className="mb-3 flex flex-wrap items-end gap-3 rounded-md border border-gray-200 bg-gray-50 p-3">
          {FIELDS.map((f) => (
            <Field key={f.key} label={f.label} className="w-52">
              <Select value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                <option value="">(no cambiar)</option>
                {Object.entries(f.options).map(([code, name]) => <option key={code} value={code}>{code} - {name}</option>)}
              </Select>
            </Field>
          ))}
          <Button variant="primary" disabled={!ids.length || !Object.keys(chosen).length || run.isPending} onClick={() => void apply()}>
            Aplicar a {ids.length} documentos
          </Button>
        </div>
      )}
      <div className="mb-3 flex flex-col gap-2">
        {(run.error ?? list.error) != null && <Alert>{errorMessage(run.error ?? list.error)}</Alert>}
        {run.data && !run.isPending && <Alert kind="success">Se clasificaron {run.data.changed} documentos.</Alert>}
      </div>
      {list.isLoading && <Loading />}
      {list.data && rows.length === 0 && (
        <p className="py-6 text-sm text-gray-500">{onlyPending ? 'Todas las compras del mes están clasificadas.' : 'No hay compras en el mes.'}</p>
      )}
      {rows.length > 0 && (
        <Table aria-label="Compras por clasificar">
          <thead>
            <tr>
              <Th className="w-10">
                <input type="checkbox" aria-label="Elegir todas" checked={ids.length === rows.length}
                  onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />
              </Th>
              <Th className="w-24">Fecha</Th><Th>Documento</Th><Th>Proveedor</Th><Th>Concepto</Th><Th className="w-28 text-right">Total</Th>
              <Th>Clasificación</Th><Th>Sector</Th><Th>Costo o gasto</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className={cx(rowClass, 'cursor-pointer', picked.has(e.id) && selectedRowClass)} onClick={() => toggle(e.id)}>
                <Td>
                  <input type="checkbox" aria-label={`Elegir ${e.number}`} checked={picked.has(e.id)} onClick={(x) => x.stopPropagation()} onChange={() => toggle(e.id)} />
                </Td>
                <Td>{formatDate(e.documentDate)}</Td>
                <Td>{taxDocumentType(e.documentTypeCode)?.name} <span className="font-mono text-xs">{e.number}</span></Td>
                <Td>{e.partyName}</Td><Td>{e.concept}</Td><MoneyTd value={e.total} showZero />
                <Td>{COST_CLASSES[e.costClass ?? '']}</Td><Td>{COST_SECTORS[e.sector ?? '']}</Td><Td>{COST_TYPES[e.costType ?? '']}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  )
}
