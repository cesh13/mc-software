'use client'

import { useState } from 'react'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { todayIso } from '../format'
import { useCatalog } from '../use-inventory'
import { useCreateCount } from './use-counts'

export function NewCountDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const warehouses = useCatalog('warehouses')
  const groups = useCatalog('groups')
  const create = useCreateCount()
  const [v, setV] = useState({ date: todayIso(), warehouseId: '', groupId: '', includeZero: false, notes: '' })
  const [localError, setLocalError] = useState<string | null>(null)
  const set = (patch: Partial<typeof v>) => setV((cur) => ({ ...cur, ...patch }))

  async function submit() {
    if (create.isPending) return
    const missing = !v.warehouseId ? 'Elija la bodega.' : !v.date ? 'Escriba la fecha (dd/mm/aaaa).' : null
    setLocalError(missing)
    if (missing) return
    try {
      onCreated((await create.mutateAsync(v)).id)
    } catch {
      // Shown below.
    }
  }

  return (
    <Dialog open title="Nueva toma física" onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancelar (Esc)</Button>
        <Button variant="primary" disabled={create.isPending} onClick={() => void submit()}>Abrir (F10)</Button>
      </>
    }>
      <div className="grid grid-cols-2 gap-3" onKeyDown={(e) => {
        if (e.key !== 'F10') return
        e.preventDefault()
        void submit()
      }}>
        <Field label="Bodega">
          <Select autoFocus value={v.warehouseId} onChange={(e) => set({ warehouseId: e.target.value })}>
            <option value="">Elija…</option>
            {(warehouses.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
          </Select>
        </Field>
        <Field label="Fecha del conteo"><DateInput value={v.date} onChange={(date) => set({ date })} /></Field>
        <Field label="Grupo" className="col-span-2">
          <Select value={v.groupId} onChange={(e) => set({ groupId: e.target.value })}>
            <option value="">Todos</option>
            {(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.code} - {g.name}</option>)}
          </Select>
        </Field>
        <div className="col-span-2">
          <Checkbox label="Incluir productos sin existencia en la bodega" checked={v.includeZero} onChange={(e) => set({ includeZero: e.target.checked })} />
        </div>
        <Field label="Observaciones" className="col-span-2"><Input value={v.notes} maxLength={250} onChange={(e) => set({ notes: e.target.value })} /></Field>
        <p className="col-span-2 text-xs text-gray-500">Se compara con la existencia al final de esa fecha, y el ajuste queda con esa misma fecha.</p>
        {(localError || create.error != null) && <div className="col-span-2"><Alert>{localError ?? errorMessage(create.error)}</Alert></div>}
      </div>
    </Dialog>
  )
}
