'use client'

import { useId, useState } from 'react'
import type { CountLinesInput } from '@accounting/shared'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Field, Input } from '@/components/ui/form'
import { parseQtyInput } from '../format'
import { useItems } from '../use-inventory'

const EMPTY = { code: '', lotNo: '', expiresOn: '', qty: '' }

// A product (or lot) found while counting that is not on the sheet.
export function AddCountLine({ busy, onAdd, onError }: {
  busy: boolean
  onAdd: (line: CountLinesInput['lines'][number]) => Promise<boolean>
  onError: (message: string) => void
}) {
  const listId = useId()
  const items = (useItems().data ?? []).filter((i) => !i.isService)
  const [v, setV] = useState(EMPTY)
  const item = items.find((i) => i.code === v.code.trim().toUpperCase())
  const set = (patch: Partial<typeof v>) => setV((cur) => ({ ...cur, ...patch }))

  async function add() {
    const countedQty = parseQtyInput(v.qty)
    if (!item) return onError(`El código ${v.code || '(vacío)'} no existe.`)
    if (countedQty === null) return onError('Escriba la cantidad contada del producto que agrega.')
    if (await onAdd({ itemId: item.id, lotNo: v.lotNo, expiresOn: v.expiresOn || null, countedQty })) setV(EMPTY)
  }

  return (
    <div className="mt-3 flex flex-wrap items-end gap-3 print:hidden">
      <Field label="Agregar producto" className="w-44">
        <Input list={listId} value={v.code} className="font-mono uppercase" onChange={(e) => set({ code: e.target.value })} />
      </Field>
      <datalist id={listId}>{items.map((i) => <option key={i.id} value={i.code}>{i.name}</option>)}</datalist>
      {item?.tracksLots && (
        <>
          <Field label="Lote" className="w-32"><Input value={v.lotNo} maxLength={30} onChange={(e) => set({ lotNo: e.target.value })} /></Field>
          <Field label="Vence" className="w-40"><DateInput value={v.expiresOn} onChange={(expiresOn) => set({ expiresOn })} /></Field>
        </>
      )}
      <Field label="Contado" className="w-28">
        <Input value={v.qty} inputMode="decimal" className="text-right tabular-nums" onChange={(e) => set({ qty: e.target.value })} />
      </Field>
      <Button disabled={busy} onClick={() => void add()}>Agregar línea</Button>
      <span className="pb-2 text-sm text-gray-600">{item?.name ?? ''}</span>
    </div>
  )
}
