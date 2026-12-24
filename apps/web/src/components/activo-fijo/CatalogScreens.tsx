'use client'

import { useState } from 'react'
import type { FaCategory, FaCustodian, FaLocation } from '@accounting/shared'
import { SetupScreen, type SetupColumn, type SetupItem } from '@/components/contabilidad/entries/SetupScreen'
import { useAccounts } from '@/components/contabilidad/coa/use-coa'
import { FormDialog, type FormField } from '@/components/inventario/FormDialog'
import { monthsFromYears, YEARS_ERROR, yearsText } from './format'
import { useFaCatalog, useFaCatalogMutations, type FaCatalog } from './use-fixed-assets'

type Values = Record<string, string | boolean | null>

function CatalogScreen<T extends SetupItem>(p: {
  catalog: FaCatalog; title: string; noun: string; fields: FormField[]; columns: SetupColumn<T>[]
  initial: (item: T | null) => Values
  toInput?: (values: Values) => Record<string, unknown>
}) {
  const [showInactive, setShowInactive] = useState(false)
  const [formError, setFormError] = useState<unknown>(null)
  const list = useFaCatalog(p.catalog, showInactive)
  const { save, setActive } = useFaCatalogMutations(p.catalog)
  return (
    <SetupScreen<T>
      title={p.title}
      managePermission="fa.config.manage"
      noun={p.noun}
      deactivateNote="No se podrá usar en activos nuevos."
      rows={list.data as unknown as T[] | undefined}
      loading={list.isLoading}
      error={list.error}
      showInactive={showInactive}
      onShowInactive={setShowInactive}
      setActive={setActive}
      columns={[
        { label: 'Código', className: 'w-28 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>}</> },
        ...p.columns,
      ]}
      renderDialog={(state, close, onSaved) => {
        const edit = state.mode === 'edit' ? state.item : null
        return (
          <FormDialog
            key={edit?.id ?? 'add'}
            title={`${edit ? 'Modificar' : 'Agregar'} ${p.noun}`}
            fields={p.fields}
            initial={p.initial(edit)}
            editing={!!edit}
            saving={save.isPending}
            error={formError}
            onClose={() => {
              setFormError(null)
              close()
            }}
            onSave={async (values) => {
              setFormError(null)
              try {
                onSaved((await save.mutateAsync({ id: edit?.id, input: p.toInput ? p.toInput(values) : values })) as T)
              } catch (err) {
                setFormError(err)
              }
            }}
          />
        )
      }}
    />
  )
}

const code: FormField = { key: 'code', label: 'Código', kind: 'text', maxLength: 10, upper: true, required: true }
const name = (maxLength: number): FormField => ({ key: 'name', label: 'Nombre', kind: 'text', maxLength, required: true })

export function CategoriesScreen() {
  const { byId } = useAccounts()
  const acc = (id: string | null) => (id ? byId.get(id)?.code ?? '' : '')
  const mono = 'w-28 font-mono text-xs'
  return (
    <CatalogScreen<FaCategory>
      catalog="categories" title="Clasificaciones de activos" noun="clasificación"
      initial={(c) => ({
        code: c?.code ?? '', name: c?.name ?? '', years: yearsText(c?.defaultLifeMonths), assetAccountId: c?.assetAccountId ?? null,
        accumAccountId: c?.accumAccountId ?? null, expenseAccountId: c?.expenseAccountId ?? null, lossAccountId: c?.lossAccountId ?? null,
      })}
      toInput={({ years, ...rest }) => {
        const months = monthsFromYears(String(years ?? ''))
        if (months === undefined) throw new Error(YEARS_ERROR)
        return { ...rest, defaultLifeMonths: months }
      }}
      fields={[
        code, name(70),
        { key: 'years', label: 'Vida útil sugerida (años)', kind: 'text', maxLength: 6, span: 2 },
        { key: 'assetAccountId', label: 'Cuenta del activo', kind: 'account' },
        { key: 'accumAccountId', label: 'Cuenta de depreciación acumulada', kind: 'account' },
        { key: 'expenseAccountId', label: 'Cuenta de gasto por depreciación', kind: 'account' },
        { key: 'lossAccountId', label: 'Cuenta de pérdida', kind: 'account' },
      ]}
      columns={[
        { label: 'Vida útil', className: 'w-24', render: (r) => (r.defaultLifeMonths ? `${yearsText(r.defaultLifeMonths)} años` : '') },
        { label: 'Cta. activo', className: mono, render: (r) => acc(r.assetAccountId) },
        { label: 'Cta. depreciación', className: mono, render: (r) => acc(r.accumAccountId) },
        { label: 'Cta. gasto', className: mono, render: (r) => acc(r.expenseAccountId) },
      ]}
    />
  )
}

export function LocationsScreen() {
  return (
    <CatalogScreen<FaLocation>
      catalog="locations" title="Áreas o ubicaciones" noun="área"
      initial={(l) => ({ code: l?.code ?? '', name: l?.name ?? '', notes: l?.notes ?? '' })}
      fields={[code, name(70), { key: 'notes', label: 'Observaciones', kind: 'text', maxLength: 250, span: 2 }]}
      columns={[{ label: 'Observaciones', render: (r) => r.notes ?? '' }]}
    />
  )
}

export function CustodiansScreen() {
  return (
    <CatalogScreen<FaCustodian>
      catalog="custodians" title="Responsables de activos" noun="responsable"
      initial={(c) => ({ code: c?.code ?? '', name: c?.name ?? '', phone: c?.phone ?? '', address: c?.address ?? '', notes: c?.notes ?? '' })}
      fields={[
        code, name(50),
        { key: 'phone', label: 'Teléfono', kind: 'text', maxLength: 25 },
        { key: 'address', label: 'Dirección', kind: 'text', maxLength: 100 },
        { key: 'notes', label: 'Observaciones', kind: 'text', maxLength: 150, span: 2 },
      ]}
      columns={[
        { label: 'Teléfono', className: 'w-36', render: (r) => r.phone ?? '' },
        { label: 'Observaciones', render: (r) => r.notes ?? '' },
      ]}
    />
  )
}
