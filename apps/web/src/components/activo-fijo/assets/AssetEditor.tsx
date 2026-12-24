'use client'

import { useState } from 'react'
import type { FaAsset, FaCategory } from '@accounting/shared'
import { ApiError, apiFetch, errorMessage, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { Button } from '@/components/ui/button'
import { Alert, ConfirmDialog, PageHeader } from '@/components/ui/feedback'
import { ActionToolbar } from '@/components/ui/toolbar'
import { todayIso } from '@/components/inventario/format'
import { FA_API, useFaCatalog, useFaMutation } from '../use-fixed-assets'
import { applyCategory, inputOf, takeCategoryAccounts, valuesOf, type AssetValues } from './asset-values'
import { AssetFields } from './AssetFields'

export function AssetEditor({ asset, onClose, onSaved }: { asset: FaAsset | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const [v, setV] = useState<AssetValues>(() => valuesOf(asset, todayIso()))
  const [dirty, setDirty] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<unknown>(null)
  // Message of the API asking to accept the new monthly amount.
  const [recalc, setRecalc] = useState<string | null>(null)
  const [conflict, setConflict] = useState<FaCategory | null>(null)
  const categories = useFaCatalog('categories', true)
  const save = useFaMutation((input: Record<string, unknown>) =>
    asset
      ? apiFetch<FaAsset>(`${FA_API}/assets/${asset.id}`, { method: 'PATCH', json: input })
      : apiFetch<FaAsset>(`${FA_API}/assets`, { json: input }))

  const set = <K extends keyof AssetValues>(key: K, value: AssetValues[K]) => {
    setDirty(true)
    setV((cur) => ({ ...cur, [key]: value }))
  }

  function pickCategory(id: string) {
    const category = categories.data?.find((c) => c.id === id)
    if (!category) return set('categoryId', id)
    const next = applyCategory(v, category)
    setDirty(true)
    setV(next.values)
    setConflict(next.conflict ? category : null)
  }

  async function suggest() {
    try {
      const prefix = v.code.replace(/\d+$/, '')
      set('code', (await apiFetch<{ code: string }>(`${FA_API}/assets/next-code${qs({ prefix })}`)).code)
    } catch (err) {
      setError(err)
    }
  }

  async function submit(confirmRecalc = false) {
    if (save.isPending) return
    setError(null)
    setRecalc(null)
    try {
      onSaved((await save.mutateAsync({ ...inputOf(v), ...(asset && confirmRecalc ? { confirmRecalc } : {}) })).id)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'recalc_confirm') setRecalc(err.message)
      else setError(err)
    }
  }

  const leave = () => (dirty ? setLeaving(true) : onClose())
  return (
    <div>
      <PageHeader title={asset ? `Modificar activo ${asset.code}` : 'Agregar activo'} subtitle={empresa.name} />
      <div className="mb-3">
        <ActionToolbar
          shortcuts={!recalc && !leaving}
          actions={{ grabar: save.isPending ? undefined : () => void submit(), cancelar: leave }}
        />
      </div>
      {error != null && <div className="mb-3"><Alert>{errorMessage(error)}</Alert></div>}
      {conflict && (
        <div className="mb-3">
          <Alert kind="info">
            <span className="mr-3">La clasificación {conflict.name} usa otras cuentas contables. ¿Desea cambiar también las del activo?</span>
            <span className="inline-flex gap-2">
              <Button size="sm" variant="primary" onClick={() => { setV((cur) => takeCategoryAccounts(cur, conflict)); setConflict(null) }}>Usar las de la clasificación</Button>
              <Button size="sm" onClick={() => setConflict(null)}>Dejar las actuales</Button>
            </span>
          </Alert>
        </div>
      )}
      <AssetFields
        v={v} set={set} onCategory={pickCategory} onSuggestCode={asset ? undefined : () => void suggest()}
        locked={!!asset && asset.installments > asset.openingInstallments}
      />
      <ConfirmDialog
        open={recalc !== null} title="Cambiar la cuota mensual" confirmLabel="Aceptar el cambio" message={recalc}
        onConfirm={() => void submit(true)} onClose={() => setRecalc(null)}
      />
      <ConfirmDialog
        open={leaving} title="Salir sin grabar" confirmLabel="Salir sin grabar" message="Hay cambios que no se han grabado. ¿Desea salir y perderlos?"
        onConfirm={onClose} onClose={() => setLeaving(false)}
      />
    </div>
  )
}
