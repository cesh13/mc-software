'use client'

import { useId } from 'react'
import { Trash2 } from 'lucide-react'
import { LINE_TAX_LABELS, LINE_TAXES, saleLineAmounts, type LineTax, type SaleItem, type SaleType } from '@accounting/shared'
import { apiFetch, qs } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { Input, Select } from '@/components/ui/form'
import { Td, Th } from '@/components/ui/table'
import { formatQty, parseQtyInput } from '@/components/inventario/format'
import { useItemStock } from '@/components/inventario/use-inventory'
import { SALES } from './use-sales'

export type SaleDraftLine = {
  key: number; code: string; itemId: string | null; description: string; quantity: string; lotNo: string; unitPrice: string; discountPct: string
  tax: LineTax | ''; last: string | null
}
let seq = 0
export const blankSaleLine = (): SaleDraftLine =>
  ({ key: ++seq, code: '', itemId: null, description: '', quantity: '', lotNo: '', unitPrice: '', discountPct: '', tax: '', last: null })

type Suggestion = { price: string | null; last: { price: string; date: string; number: string } | null }
type Props = {
  lines: SaleDraftLine[]; items: SaleItem[]; type: SaleType; warehouseId: string; partyId: string | null; date: string
  onChange: (update: (lines: SaleDraftLine[]) => SaleDraftLine[]) => void
}

// Capture grid with the columns of the old screen: Producto, Descripción, Unidades,
// Lote, Precio Unit., % Desc. and SubTotal. Choosing a product proposes its price.
export function SaleLines(p: Props) {
  const listId = useId()
  const byCode = new Map(p.items.map((i) => [i.code.toUpperCase(), i]))
  const byId = new Map(p.items.map((i) => [i.id, i]))
  const update = (key: number, patch: Partial<SaleDraftLine>) => p.onChange((lines) => {
    const next = lines.map((l) => (l.key === key ? { ...l, ...patch } : l))
    if (next[next.length - 1]?.itemId) next.push(blankSaleLine())
    return next
  })
  const remove = (key: number) => p.onChange((lines) => {
    const next = lines.filter((l) => l.key !== key)
    return next.length ? next : [blankSaleLine()]
  })

  async function choose(key: number, text: string) {
    const code = text.toUpperCase()
    const item = byCode.get(code)
    update(key, { code, itemId: item?.id ?? null, description: item?.name ?? '', tax: '', last: null, ...(item ? {} : { unitPrice: '' }) })
    if (!item) return
    try {
      const s = await apiFetch<Suggestion>(`${SALES}/price${qs({ itemId: item.id, type: p.type, partyId: p.partyId ?? undefined, date: p.date })}`)
      p.onChange((lines) => lines.map((l) => (l.key === key && l.itemId === item.id && !l.unitPrice
        ? { ...l, unitPrice: s.price ?? '', last: s.last && `Último precio a este cliente: ${s.last.price} (${s.last.number})` } : l)))
    } catch {
      // No proposal: the price is typed.
    }
  }

  // The column is only there when a product of the sale is kept by lots.
  const lots = p.lines.some((l) => l.itemId && byId.get(l.itemId)?.tracksLots)
  return (
    <div className="overflow-auto rounded-md border border-gray-200 bg-white">
      <datalist id={listId}>{p.items.map((i) => <option key={i.id} value={i.code}>{i.name}</option>)}</datalist>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <Th className="w-8">#</Th><Th className="w-32">Producto</Th><Th className="min-w-[12rem]">Descripción</Th><Th className="w-24 text-right">Existencia</Th><Th className="w-24 text-right">Unidades</Th>
            {lots && <Th className="w-24">Lote</Th>}<Th className="w-28 text-right">{p.type === 'F' ? 'Precio con IVA' : 'Precio sin IVA'}</Th><Th className="w-20 text-right">% Desc.</Th>
            <Th className="min-w-[8.5rem]">Impuesto</Th><Th className="w-28 text-right">SubTotal</Th><Th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {p.lines.map((l, n) => {
            const item = l.itemId ? byId.get(l.itemId) : undefined
            const text = (field: 'quantity' | 'unitPrice' | 'discountPct', label: string) => (
              <Input value={l[field]} inputMode="decimal" disabled={!item} className="text-right tabular-nums" aria-label={`${label} línea ${n + 1}`}
                title={field === 'unitPrice' ? l.last ?? undefined : undefined} onChange={(e) => update(l.key, { [field]: e.target.value })} />
            )
            return (
              <tr key={l.key}>
                <Td className="text-xs text-gray-400">{n + 1}</Td>
                <Td><Input list={listId} value={l.code} aria-label={`Producto línea ${n + 1}`} className="font-mono uppercase" onChange={(e) => void choose(l.key, e.target.value)} /></Td>
                <Td>{item
                  ? <Input value={l.description} maxLength={500} aria-label={`Descripción línea ${n + 1}`} onChange={(e) => update(l.key, { description: e.target.value })} />
                  : <span className="text-xs italic text-gray-400">{l.code ? 'Producto no encontrado' : ''}</span>}</Td>
                <Td className="text-right text-xs tabular-nums text-gray-600">{item && !item.isService && <Stock itemId={item.id} warehouseId={p.warehouseId} />}</Td>
                <Td>{text('quantity', 'Unidades')}</Td>
                {lots && <Td><Input value={l.lotNo} disabled={!item?.tracksLots} maxLength={40} aria-label={`Lote línea ${n + 1}`} onChange={(e) => update(l.key, { lotNo: e.target.value })} /></Td>}
                <Td>{text('unitPrice', 'Precio')}</Td>
                <Td>{text('discountPct', 'Descuento')}</Td>
                <Td>
                  <Select value={l.tax} disabled={!item || p.type === 'E'} aria-label={`Impuesto línea ${n + 1}`} onChange={(e) => update(l.key, { tax: e.target.value as LineTax | '' })}>
                    <option value="">Según ficha</option>
                    {LINE_TAXES.map((t) => <option key={t} value={t}>{LINE_TAX_LABELS[t]}</option>)}
                  </Select>
                </Td>
                <Td className="text-right tabular-nums">{lineAmount(p.type, l)}</Td>
                <Td>{l.code && <button aria-label={`Quitar línea ${n + 1}`} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600" onClick={() => remove(l.key)}><Trash2 size={14} /></button>}</Td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function lineAmount(type: SaleType, l: SaleDraftLine): string {
  const [quantity, unitPrice, discountPct] = [parseQtyInput(l.quantity), parseQtyInput(l.unitPrice), parseQtyInput(l.discountPct || '0')]
  if (!quantity || !unitPrice || discountPct === null) return ''
  return formatMoney(saleLineAmounts(type, { quantity, unitPrice, discountPct, tax: 'exento' }, '0').amount)
}

function Stock({ itemId, warehouseId }: { itemId: string; warehouseId: string }) {
  const stock = useItemStock(itemId, warehouseId)
  return <>{stock.data ? formatQty(stock.data.onHand) : ''}</>
}
