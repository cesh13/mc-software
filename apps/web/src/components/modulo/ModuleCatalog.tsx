'use client'

import { useState } from 'react'
import { SetupScreen, type SetupColumn, type SetupItem } from '@/components/contabilidad/entries/SetupScreen'
import { FormDialog, type FormField } from '@/components/inventario/FormDialog'
import { apiFetch } from '@/lib/api'
import { useModuleMutation, useModuleQuery } from './use-module'

type Values = Record<string, string | boolean | null>

// Maintenance of a small catalog served by `catalogRouter` (docs/module-guide.md).
export function ModuleCatalog<T extends SetupItem>(p: {
  url: string
  title: string
  noun: string
  permission: string
  fields: FormField[]
  blank: Values
  columns: SetupColumn<T>[]
  // Last touch before sending, e.g. to turn a text into a number.
  prepare?: (values: Values) => Record<string, unknown>
}) {
  const [showInactive, setShowInactive] = useState(false)
  const list = useModuleQuery<T[]>(p.url, { inactive: showInactive })
  const save = useModuleMutation((v: { id?: string; input: Record<string, unknown> }) =>
    apiFetch<T>(v.id ? `${p.url}/${v.id}` : p.url, { method: v.id ? 'PATCH' : 'POST', json: v.input }))
  const setActive = useModuleMutation((v: { id: string; active: boolean }) =>
    apiFetch(`${p.url}/${v.id}/${v.active ? 'reactivate' : 'deactivate'}`, { method: 'POST' }))
  return (
    <SetupScreen<T>
      title={p.title} managePermission={p.permission} noun={p.noun} rows={list.data} loading={list.isLoading} error={list.error}
      showInactive={showInactive} onShowInactive={setShowInactive} setActive={setActive} columns={p.columns}
      renderDialog={(state, close, onSaved) => {
        const edit = state.mode === 'edit' ? (state.item as T & Values) : null
        const initial = Object.fromEntries(Object.keys(p.blank).map((k) => [k, edit ? edit[k] ?? null : p.blank[k]!]))
        return (
          <FormDialog
            key={edit?.id ?? 'add'} title={`${edit ? 'Modificar' : 'Agregar'} ${p.noun}`} fields={p.fields} initial={initial}
            editing={!!edit} saving={save.isPending} error={save.error}
            onClose={() => { save.reset(); close() }}
            onSave={async (values) => onSaved(await save.mutateAsync({ id: edit?.id, input: p.prepare ? p.prepare(values) : values }))}
          />
        )
      }}
    />
  )
}
