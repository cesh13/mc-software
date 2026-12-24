'use client'

import { useState, type ReactNode } from 'react'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { openPrintPreview } from '@/lib/print'
import { cx } from '@/components/ui/button'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Input } from '@/components/ui/form'
import { Table, Td, Th, rowClass, selectedRowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'

type Row = { id: string; isActive: boolean; employeeCode: string; employeeName: string }
export type RecordColumn<T> = { label: string; className?: string; render: (r: T) => ReactNode }

// List of things registered to employees (ausencias, vacaciones, descuentos):
// add, optionally modify, and void with a confirmation.
export function RecordsScreen<T extends Row>(p: {
  title: string; noun: string; emptyMessage: string
  canManage: boolean
  list: { data: T[] | undefined; isLoading: boolean; error: unknown }
  inactive: boolean; onInactive: (v: boolean) => void
  columns: RecordColumn<T>[]
  onAdd: () => void
  onEdit?: (row: T) => void
  voidNote: string
  onVoid: { mutate: (id: string, o: { onSuccess: () => void }) => void; error: unknown; isPending: boolean; reset: () => void }
  dialogOpen: boolean
  extra?: (selected: T | null) => ReactNode
}) {
  const { empresa } = useEmpresa()
  const [text, setText] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const q = text.trim().toLowerCase()
  const rows = (p.list.data ?? []).filter((r) => !q || `${r.employeeCode} ${r.employeeName}`.toLowerCase().includes(q))
  const selected = rows.find((r) => r.id === selectedId) ?? null
  const usable = p.canManage && selected?.isActive ? selected : null
  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">{p.title} - {empresa.name}</h1>
      <PageHeader title={p.title} subtitle={empresa.name} actions={p.extra?.(selected)} />
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <ActionToolbar
          shortcuts={!p.dialogOpen && !confirm}
          actions={{
            agregar: p.canManage ? p.onAdd : undefined,
            ...(p.onEdit ? { modificar: usable ? () => p.onEdit!(usable) : undefined } : {}),
            anular: usable ? () => { p.onVoid.reset(); setConfirm(true) } : undefined,
            imprimir: openPrintPreview,
          }}
        />
        <div className="w-60"><Input aria-label="Buscar empleado" placeholder="Código o nombre del empleado" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <Checkbox label="Mostrar anulados" checked={p.inactive} onChange={(e) => p.onInactive(e.target.checked)} />
      </div>
      {p.list.isLoading && <Loading />}
      {p.list.error != null && <Alert>{errorMessage(p.list.error)}</Alert>}
      {p.list.data && rows.length === 0 && <p className="py-6 text-sm text-gray-500">{q ? 'Ningún empleado coincide con la búsqueda.' : p.emptyMessage}</p>}
      {rows.length > 0 && (
        <Table aria-label={p.title}>
          <thead><tr><Th className="w-24">Código</Th><Th>Empleado</Th>{p.columns.map((c) => <Th key={c.label} className={c.className}>{c.label}</Th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id} tabIndex={0} aria-selected={r.id === selectedId}
                className={cx(rowClass, 'cursor-default', r.id === selectedId && selectedRowClass, !r.isActive && 'text-gray-400 line-through')}
                onClick={() => setSelectedId(r.id)} onFocus={() => setSelectedId(r.id)}
                onDoubleClick={() => p.canManage && r.isActive && p.onEdit?.(r)}
              >
                <Td className="font-mono text-xs">{r.employeeCode}</Td><Td>{r.employeeName}</Td>
                {p.columns.map((c) => <Td key={c.label} className={c.className}>{c.render(r)}</Td>)}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={confirm && !!selected} danger title={`Anular ${p.noun}`} confirmLabel="Anular"
        message={
          <>
            ¿Desea anular {p.noun} de {selected?.employeeName}? {p.voidNote}
            {p.onVoid.error != null && <span className="mt-2 block text-red-700">{errorMessage(p.onVoid.error)}</span>}
          </>
        }
        onConfirm={() => selected && !p.onVoid.isPending && p.onVoid.mutate(selected.id, { onSuccess: () => setConfirm(false) })}
        onClose={() => setConfirm(false)}
      />
    </div>
  )
}
