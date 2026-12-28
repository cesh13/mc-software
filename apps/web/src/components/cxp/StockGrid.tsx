'use client'

import { useId } from 'react'
import { Trash2 } from 'lucide-react'
import { ZERO, type Money } from '@accounting/shared'
import { useCatalog, useItems } from '@/components/inventario/use-inventory'
import { DateInput } from '@/components/ui/date-input'
import { Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { Td, Th } from '@/components/ui/table'

export type GoodsLine = { key: number; code: string; itemId: string | null; warehouseId: string; quantity: string; total: Money; lotNo: string; expiresOn: string }

let seq = 0
export const goodsLine = (over: Partial<GoodsLine> = {}): GoodsLine =>
  ({ key: ++seq, code: '', itemId: null, warehouseId: '', quantity: '', total: ZERO, lotNo: '', expiresOn: '', ...over })
export const isBlankGoods = (l: GoodsLine) => !l.code && !l.itemId && !l.quantity

// Products of the purchase. The amount is the one on the invoice, so nothing
// is lost to rounding; the unit cost comes from dividing it.
export function StockGrid({ lines, onChange }: { lines: GoodsLine[]; onChange: (lines: GoodsLine[]) => void }) {
  const listId = useId()
  const items = useItems()
  const warehouses = useCatalog('warehouses')
  const list = (items.data ?? []).filter((i) => i.isActive)
  const byCode = new Map(list.map((i) => [i.code, i]))
  const byId = new Map(list.map((i) => [i.id, i]))
  const only = warehouses.data?.length === 1 ? warehouses.data[0]!.id : ''
  const update = (key: number, patch: Partial<GoodsLine>) => {
    const next = lines.map((l) => (l.key === key ? { ...l, ...patch } : l))
    const last = next[next.length - 1]!
    // The next product usually goes to the same warehouse.
    if (last.itemId) next.push(goodsLine({ warehouseId: last.warehouseId }))
    onChange(next)
  }
  const remove = (key: number) => {
    const next = lines.filter((l) => l.key !== key)
    onChange(next.length ? next : [goodsLine()])
  }
  return (
    <div className="overflow-auto rounded-md border border-gray-200 bg-white">
      <datalist id={listId}>{list.map((i) => <option key={i.id} value={i.code}>{i.name}</option>)}</datalist>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <Th className="w-8">#</Th><Th className="w-36">Código</Th><Th>Descripción</Th><Th className="w-44">Bodega</Th><Th className="w-28 text-right">Cantidad</Th>
            <Th className="w-32 text-right">Total sin IVA</Th><Th className="w-28">Lote</Th><Th className="w-36">Vence</Th><Th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {lines.map((l, n) => {
            const item = l.itemId ? byId.get(l.itemId) : undefined
            const code = l.code || item?.code || ''
            return (
              <tr key={l.key}>
                <Td className="text-xs text-gray-400">{n + 1}</Td>
                <Td><Input list={listId} value={code} aria-label={`Código línea ${n + 1}`} className="font-mono uppercase" onChange={(e) => {
                  const typed = e.target.value.toUpperCase()
                  const itemId = byCode.get(typed)?.id ?? null
                  update(l.key, { code: typed, itemId, warehouseId: l.warehouseId || (itemId ? only : '') })
                }} /></Td>
                <Td className={item ? '' : 'text-xs italic text-gray-400'}>{item ? `${item.name} (${item.unit})` : code ? 'Código no encontrado' : ''}</Td>
                <Td>
                  <Select value={l.warehouseId} aria-label={`Bodega línea ${n + 1}`} onChange={(e) => update(l.key, { warehouseId: e.target.value })}>
                    <option value="">{item ? 'Elija…' : ''}</option>
                    {(warehouses.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
                  </Select>
                </Td>
                <Td><Input value={l.quantity} inputMode="decimal" className="text-right tabular-nums" aria-label={`Cantidad línea ${n + 1}`} onChange={(e) => update(l.key, { quantity: e.target.value })} /></Td>
                <Td><MoneyInput value={l.total} aria-label={`Total línea ${n + 1}`} onChange={(total) => update(l.key, { total })} /></Td>
                <Td><Input value={l.lotNo} disabled={!item?.tracksLots} maxLength={30} aria-label={`Lote línea ${n + 1}`} onChange={(e) => update(l.key, { lotNo: e.target.value })} /></Td>
                <Td><DateInput value={l.expiresOn} disabled={!item?.tracksLots} aria-label={`Vencimiento línea ${n + 1}`} onChange={(expiresOn) => update(l.key, { expiresOn })} /></Td>
                <Td>{!isBlankGoods(l) && (
                  <button aria-label={`Quitar línea ${n + 1}`} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600" onClick={() => remove(l.key)}><Trash2 size={14} /></button>
                )}</Td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
