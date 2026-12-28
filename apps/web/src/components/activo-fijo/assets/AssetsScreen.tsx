'use client'

import { useRef, useState } from 'react'
import { FA_STATUS_LABELS } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { useDebounced } from '@/lib/use-debounced'
import { cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useAssets, useFaCatalog } from '../use-fixed-assets'
import { AssetEditor } from './AssetEditor'
import { AssetView } from './AssetView'

type Mode = { kind: 'list' } | { kind: 'new' } | { kind: 'view'; id: string }

// Legacy "Mantenimiento de activos": the list first, then the record.
export function AssetsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const [text, setText] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [retired, setRetired] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const categories = useFaCatalog('categories', true)
  const list = useAssets({ q: useDebounced(text.trim()) || undefined, categoryId: categoryId || undefined, inactive: retired ? '1' : undefined })
  const toList = () => setMode({ kind: 'list' })

  if (mode.kind === 'new') return <AssetEditor asset={null} onClose={toList} onSaved={(id) => setMode({ kind: 'view', id })} />
  if (mode.kind === 'view') return <AssetView id={mode.id} onClose={toList} />

  const rows = list.data ?? []
  const add = can('fa.asset.manage') ? () => setMode({ kind: 'new' }) : undefined
  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">Activos - {empresa.name}</h1>
      <PageHeader title="Activos" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3 print:hidden">
        <ActionToolbar actions={{ agregar: add, buscar: () => search.current?.focus(), imprimir: openPrintPreview }} />
        <Field label="Buscar activo"><Input ref={search} value={text} placeholder="Código, nombre, modelo o serie" onChange={(e) => setText(e.target.value)} /></Field>
        <Field label="Clasificación">
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Todas</option>
            {(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
          </Select>
        </Field>
        <Checkbox label="Mostrar retirados" checked={retired} onChange={(e) => setRetired(e.target.checked)} />
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && !rows.length && (
        <p className="py-6 text-sm text-gray-500">
          {text || categoryId ? 'Ningún activo coincide con la búsqueda.' : <>No hay activos registrados. {add && 'Use Agregar para crear el primero.'}</>}
        </p>
      )}
      {rows.length > 0 && (
        <Table aria-label="Activos">
          <thead>
            <tr>
              <Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-44">Clasificación</Th><Th className="w-40">Área</Th>
              <Th className="w-24">Compra</Th><Th className="w-28 text-right">Valor</Th><Th className="w-28 text-right">Acumulada</Th>
              <Th className="w-28 text-right">En libros</Th><Th className="w-28">Estado</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr
                key={a.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer focus:bg-blue-100/70 focus:outline-none', !a.isActive && 'text-gray-400')}
                onClick={() => setMode({ kind: 'view', id: a.id })}
                onKeyDown={(e) => e.key === 'Enter' && setMode({ kind: 'view', id: a.id })}
              >
                <Td className="font-mono text-xs">{a.code}</Td><Td>{a.name}</Td><Td>{a.categoryName}</Td><Td>{a.locationName ?? ''}</Td>
                <Td>{formatDate(a.acquisitionDate)}</Td><MoneyTd value={a.acquisitionCost} showZero /><MoneyTd value={a.accumulated} showZero />
                <MoneyTd value={a.bookValue} showZero /><Td>{a.isDepreciable || !a.isActive ? FA_STATUS_LABELS[a.status] : 'No se deprecia'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  )
}
