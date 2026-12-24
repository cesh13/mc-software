'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ACCOUNT_TYPE_LABELS, type Account } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { ExportButtons } from '@/components/ui/export-buttons'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { ActionToolbar } from '@/components/ui/toolbar'
import { AccountDialog, type AccountDialogState } from './AccountDialog'
import { AccountsTable, rowDomId } from './AccountsTable'
import { DeactivateDialog } from './DeactivateDialog'
import { RecodeDialog } from './RecodeDialog'
import { BudgetGroupsDialog } from './BudgetGroupsDialog'
import { CatalogFilters } from './CatalogFilters'
import { catalogDoc } from '../reports/export-docs'
import { useCatalogView } from './use-catalog-view'
import { useAccounts, useCoaMutations } from './use-coa'
import { openPrintPreview } from '@/lib/print'

export function CatalogScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const accounts = useAccounts()
  const view = useCatalogView(accounts.data)
  const { reveal } = view
  const { setAccountActive } = useCoaMutations()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scrollTick, setScrollTick] = useState(0)
  const [dialog, setDialog] = useState<AccountDialogState | null>(null)
  const [confirm, setConfirm] = useState<Account | null>(null)
  const [recode, setRecode] = useState<Account | null>(null)
  const [groupsOpen, setGroupsOpen] = useState(false)
  const tableRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const selected = selectedId ? accounts.byId.get(selectedId) ?? null : null
  const busy = dialog !== null || confirm !== null || recode !== null || groupsOpen
  const focusTable = () => setTimeout(() => tableRef.current?.focus(), 0)

  const select = useCallback((id: string) => {
    setSelectedId(id)
    setScrollTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (selectedId) document.getElementById(rowDomId(selectedId))?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, scrollTick])

  // /contabilidad/catalogo?code=... selects that account once the list is loaded.
  const codeParam = useSearchParams().get('code')
  const handledCode = useRef<string | null>(null)
  useEffect(() => {
    if (!codeParam || !accounts.data || handledCode.current === codeParam) return
    handledCode.current = codeParam
    const hit = accounts.data.find((a) => a.code === codeParam)
    if (hit) {
      reveal(hit)
      select(hit.id)
    }
  }, [codeParam, accounts.data, reveal, select])

  function openAdd() {
    const parent = !selected
      ? null
      : selected.isDetail
        ? selected.parentId
          ? accounts.byId.get(selected.parentId) ?? null
          : null
        : selected
    setDialog({ mode: 'add', parent })
  }
  const openEdit = (a: Account | null) => {
    if (a) setDialog({ mode: 'edit', account: a })
  }
  const closeDialog = () => {
    setDialog(null)
    focusTable()
  }

  async function toggleActive(a: Account, active: boolean) {
    try {
      await setAccountActive.mutateAsync({ id: a.id, active })
      setConfirm(null)
      focusTable()
    } catch {
      // The error stays visible in the confirm dialog or the alert below.
    }
  }

  function searchEnter() {
    const first = view.rows[0]
    if (first && (!selected || !view.rows.includes(selected))) select(first.id)
    tableRef.current?.focus()
  }

  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">Catálogo de cuentas - {empresa.name}</h1>
      <PageHeader
        title="Catálogo de cuentas"
        subtitle={empresa.name}
        actions={
          <>
            {selected && !selected.isActive && can('coa.account.deactivate') && (
              <Button onClick={() => void toggleActive(selected, true)}>Reactivar</Button>
            )}
            {selected && can('coa.account.recode') && <Button onClick={() => setRecode(selected)}>Cambiar código</Button>}
            {can('coa.budget_group.view') && <Button onClick={() => setGroupsOpen(true)}>Agrupaciones</Button>}
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <ActionToolbar
          shortcuts={!busy}
          actions={{
            agregar: can('coa.account.create') ? openAdd : undefined,
            buscar: () => searchRef.current?.focus(),
            modificar: can('coa.account.update') && selected ? () => openEdit(selected) : undefined,
            eliminar:
              can('coa.account.deactivate') && selected?.isActive
                ? () => {
                    setAccountActive.reset()
                    setConfirm(selected)
                  }
                : undefined,
            imprimir: openPrintPreview,
          }}
        />
        <ExportButtons doc={view.rows.length ? () => catalogDoc(view.rows, (a) => ACCOUNT_TYPE_LABELS[a.type]) : null} />
      </div>
      <CatalogFilters
        search={view.search}
        onSearch={view.setSearch}
        type={view.type}
        onType={view.setType}
        showInactive={view.showInactive}
        onShowInactive={view.setShowInactive}
        searchRef={searchRef}
        onSearchEnter={searchEnter}
      />
      {accounts.isLoading && <Loading />}
      {accounts.error && <Alert>{errorMessage(accounts.error)}</Alert>}
      {setAccountActive.error && !confirm && <Alert>{errorMessage(setAccountActive.error)}</Alert>}
      {accounts.data?.length === 0 && (
        <p className="py-6 text-sm text-gray-500">El catálogo está vacío. Use Agregar para crear la primera cuenta.</p>
      )}
      {!!accounts.data?.length && view.rows.length === 0 && (
        <p className="py-6 text-sm text-gray-500">Ninguna cuenta coincide con la búsqueda.</p>
      )}
      {view.rows.length > 0 && (
        <AccountsTable
          rows={view.rows}
          selectedId={selectedId}
          onSelect={select}
          onOpen={(a) => can('coa.account.update') && openEdit(a)}
          wrapRef={tableRef}
        />
      )}
      {dialog && (
        <AccountDialog
          key={dialog.mode === 'edit' ? dialog.account.id : 'add'}
          state={dialog}
          onClose={closeDialog}
          onSaved={(a) => {
            if (dialog.mode === 'add') reveal(a)
            select(a.id)
            closeDialog()
          }}
        />
      )}
      <DeactivateDialog
        account={confirm}
        error={setAccountActive.error}
        onConfirm={(a) => void toggleActive(a, false)}
        onClose={() => {
          setConfirm(null)
          focusTable()
        }}
      />
      {recode && (
        <RecodeDialog
          account={recode}
          onClose={() => {
            setRecode(null)
            focusTable()
          }}
          onDone={(a) => {
            setRecode(null)
            reveal(a)
            select(a.id)
            focusTable()
          }}
        />
      )}
      <BudgetGroupsDialog
        open={groupsOpen}
        onClose={() => {
          setGroupsOpen(false)
          focusTable()
        }}
      />
    </div>
  )
}
