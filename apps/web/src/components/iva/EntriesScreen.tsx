'use client'

import { useMemo, useState } from 'react'
import { addMoney, subMoney, taxDocumentType, ZERO, type TaxAmountKey, type TaxEntry } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useWorkPeriod } from '@/lib/work-period'
import { cx } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { EntryEditor } from './EntryEditor'
import { belongsTo, KINDS, type Kind } from './kinds'
import { useEntries } from './use-tax'

const SOURCES: Partial<Record<TaxEntry['sourceModule'], string>> = {
  manual: 'Digitado', archivo: 'Archivo', importado: 'Migrado', cxp: 'Cuentas por pagar', ventas: 'Ventas', bancos: 'Bancos', gl: 'Contabilidad',
}

const amountOf = (e: TaxEntry, keys: (TaxAmountKey | 'total')[]) => {
  const v = addMoney(...keys.map((k) => (k === 'total' ? e.total : e.amounts[k])))
  return taxDocumentType(e.documentTypeCode)?.sign === -1 ? subMoney(ZERO, v) : v
}
const matches = (e: TaxEntry, text: string) =>
  [e.number, e.partyName, e.partyNrc, e.partyNit, e.partyDui, e.generationCode, e.controlNo].some((v) => v?.toLowerCase().includes(text))

// List of a book for the working month; a click opens the document.
export function EntriesScreen({ kind }: { kind: Kind }) {
  const info = KINDS[kind]
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [period, setPeriod] = useWorkPeriod()
  const [query, setQuery] = useState('')
  const [voided, setVoided] = useState(false)
  const [open, setOpen] = useState<string | 'new' | null>(null)
  const list = useEntries(info.book, period, voided)
  const rows = useMemo(() => {
    const text = query.trim().toLowerCase()
    return (list.data ?? []).filter((e) => belongsTo(kind, e.documentTypeCode) && (!text || matches(e, text)))
  }, [list.data, kind, query])

  if (open) {
    return <EntryEditor kind={kind} period={period} ids={rows.map((r) => r.id)} id={open === 'new' ? null : open} onOpen={setOpen} onClose={() => setOpen(null)} />
  }
  const live = rows.filter((r) => r.status === 'activo')
  const sum = (keys: (TaxAmountKey | 'total')[]) => addMoney(ZERO, ...live.map((e) => amountOf(e, keys)))
  return (
    <div>
      <PageHeader title={info.title} subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar actions={{
          agregar: can('tax.entry.create') ? () => setOpen('new') : undefined,
          buscar: () => document.getElementById('buscar-iva')?.focus(),
        }} />
        <Field label="Mes de trabajo"><PeriodInput value={period} onChange={setPeriod} /></Field>
        <Field label="Buscar" className="w-64">
          <Input id="buscar-iva" value={query} placeholder="Número, nombre, NRC o NIT" onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <Checkbox label="Mostrar anulados" checked={voided} onChange={(e) => setVoided(e.target.checked)} />
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && rows.length === 0 && <p className="py-6 text-sm text-gray-500">{query ? 'Nada coincide con lo que busca.' : info.empty}</p>}
      {rows.length > 0 && (
        <Table aria-label={info.title}>
          <thead>
            <tr>
              <Th className="w-24">Fecha</Th><Th>Documento</Th><Th>Número</Th>
              {info.party && <Th className="w-28">{kind === 'excluidos' || kind === 'renta' ? 'NIT / DUI' : 'NRC'}</Th>}
              {info.party && <Th>Nombre</Th>}
              <Th className="w-28 text-right">{info.base.label}</Th><Th className="w-24 text-right">{info.tax.label}</Th>
              <Th className="w-28 text-right">Total</Th><Th className="w-32">Origen</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer', e.status === 'anulado' && 'text-gray-400 line-through')}
                onClick={() => setOpen(e.id)} onKeyDown={(k) => k.key === 'Enter' && setOpen(e.id)}>
                <Td>{formatDate(e.documentDate)}</Td>
                <Td>{taxDocumentType(e.documentTypeCode)?.name ?? e.documentTypeCode}</Td>
                <Td className="max-w-56 truncate font-mono text-xs leading-5" title={e.number}>{e.number}{e.numberTo ? ` al ${e.numberTo}` : ''}</Td>
                {info.party && <Td className="font-mono text-xs leading-5">{kind === 'excluidos' || kind === 'renta' ? e.partyNit ?? e.partyDui : e.partyNrc}</Td>}
                {info.party && <Td>{e.partyName}</Td>}
                <MoneyTd value={amountOf(e, info.base.keys)} /><MoneyTd value={amountOf(e, info.tax.keys)} /><MoneyTd value={amountOf(e, ['total'])} showZero />
                <Td className="text-xs leading-5">{e.status === 'anulado' ? 'Anulado' : SOURCES[e.sourceModule] ?? e.sourceModule}</Td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50 font-semibold">
              <Td colSpan={info.party ? 5 : 3}>Total de {live.length} documentos</Td>
              <MoneyTd bold value={sum(info.base.keys)} showZero /><MoneyTd bold value={sum(info.tax.keys)} showZero /><MoneyTd bold value={sum(['total'])} showZero />
              <Td />
            </tr>
          </tfoot>
        </Table>
      )}
    </div>
  )
}
