'use client'

import { useState } from 'react'
import Link from 'next/link'
import { STATEMENT_KINDS, STATEMENT_KIND_LABELS, type StatementKind } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button, cx } from '@/components/ui/button'
import { Alert, ConfirmDialog, Dialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th, rowClass, selectedRowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { draftOf, newDraft, type TemplateDraft } from './draft'
import { TemplateEditor } from './TemplateEditor'
import { useStatementMutations, useStatementTemplates } from './use-statements'

const KIND_HINTS: Record<StatementKind, string> = {
  comercial: 'Ventas, costo de ventas, gastos de operación e impuesto.',
  industrial: 'Agrega el costo de producción: materia prima, mano de obra, gastos de fabricación e inventarios.',
  personalizado: 'Empieza casi vacío para armarlo renglón por renglón.',
}

// Definir estados de resultados (legacy commercial, industrial and configurable statements).
export function StatementTemplatesScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const { data, isLoading, error } = useStatementTemplates()
  const { deactivate } = useStatementMutations()
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState<TemplateDraft | null>(null)
  const [open, setOpen] = useState<'new' | 'delete' | null>(null)
  const manage = can('gl.statement.manage')
  const row = data?.find((t) => t.id === selected) ?? null
  const title = 'Formatos del estado de resultados'

  if (editing) {
    return (
      <div>
        <PageHeader title={editing.id ? 'Modificar formato' : 'Nuevo formato'} subtitle={`${empresa.name} · ${STATEMENT_KIND_LABELS[editing.kind]}`} />
        <TemplateEditor initial={editing} onDone={() => setEditing(null)} />
      </div>
    )
  }
  return (
    <div className="max-w-4xl">
      <PageHeader
        title={title}
        subtitle={empresa.name}
        actions={<Link className="text-sm text-blue-700 underline" href="/contabilidad/reportes/estado-resultados">Ver el estado de resultados</Link>}
      />
      <div className="mb-3">
        <ActionToolbar
          shortcuts={open === null}
          actions={{
            agregar: manage ? () => setOpen('new') : undefined,
            modificar: manage && row ? () => setEditing(draftOf(row)) : undefined,
            eliminar: manage && row ? () => {
              deactivate.reset()
              setOpen('delete')
            } : undefined,
            copiar: manage && row ? () => setEditing({ ...draftOf(row), id: null, name: `${row.name} (copia)`.slice(0, 60) }) : undefined,
          }}
        />
      </div>
      {isLoading && <Loading />}
      {!!error && <Alert>{errorMessage(error)}</Alert>}
      {data?.length === 0 && (
        <p className="rounded-md border border-dashed border-gray-300 bg-white px-4 py-10 text-center text-sm text-gray-500">
          No hay formatos definidos. El estado de resultados sale por catálogo; con Agregar puede armar uno comercial, industrial o a la medida.
        </p>
      )}
      {!!data?.length && (
        <Table>
          <thead><tr><Th>Nombre</Th><Th>Modelo</Th><Th className="text-right">Renglones</Th><Th>Último cambio</Th></tr></thead>
          <tbody>
            {data.map((t) => (
              <tr
                key={t.id}
                tabIndex={0}
                aria-selected={t.id === selected}
                className={cx(rowClass, 'cursor-default', t.id === selected && selectedRowClass)}
                onClick={() => setSelected(t.id)}
                onFocus={() => setSelected(t.id)}
                onDoubleClick={() => manage && setEditing(draftOf(t))}
                onKeyDown={(e) => e.key === 'Enter' && manage && setEditing(draftOf(t))}
              >
                <Td>{t.name}</Td>
                <Td>{STATEMENT_KIND_LABELS[t.kind]}</Td>
                <Td className="text-right">{t.lines.length}</Td>
                <Td>{formatDate(t.updatedAt.slice(0, 10))}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {open === 'new' && (
        <NewDialog
          onClose={() => setOpen(null)}
          onCreate={(d) => {
            setOpen(null)
            setEditing(d)
          }}
        />
      )}
      <ConfirmDialog
        open={open === 'delete'}
        danger
        title="Eliminar formato"
        confirmLabel="Eliminar"
        message={
          <>
            {row && `¿Desea dejar de usar el formato "${row.name}"? Las partidas y los saldos no cambian.`}
            {deactivate.error && <span className="mt-2 block text-red-700">{errorMessage(deactivate.error)}</span>}
          </>
        }
        onClose={() => setOpen(null)}
        onConfirm={() => row && deactivate.mutate(row.id, { onSuccess: () => setOpen(null) })}
      />
    </div>
  )
}

function NewDialog({ onCreate, onClose }: { onCreate: (d: TemplateDraft) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<StatementKind>('comercial')
  const create = () => name.trim() && onCreate(newDraft(name.trim(), kind))
  return (
    <Dialog
      open
      title="Nuevo formato"
      onClose={onClose}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!name.trim()} onClick={create}>Continuar</Button></>}
    >
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); create() }}>
        <Field label="Nombre del formato"><Input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Modelo" hint={KIND_HINTS[kind]}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as StatementKind)}>
            {STATEMENT_KINDS.map((k) => <option key={k} value={k}>{STATEMENT_KIND_LABELS[k]}</option>)}
          </Select>
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
