import type { SaleCondition, SaleType } from '@accounting/shared'
import { noSupplier } from '@/components/terceros/SupplierPicker'
import { parseQtyInput, todayIso } from '@/components/inventario/format'
import type { SaleDraftLine } from './SaleLines'

export const newSale = () => ({
  seriesId: '', date: todayIso(), customer: noSupplier, customerName: '', customerDocument: '', condition: 'credito' as SaleCondition, creditDays: '',
  paymentCode: '01', paymentRef: '', warehouseId: '', salespersonId: '', purchaseOrder: '', notes: '', allowNegative: false,
  export: { itemKind: '1', customsOffice: '', regimeType: '', regime: '', incoterm: '', freight: '0.00', insurance: '0.00' },
})
export type SaleForm = ReturnType<typeof newSale>

// What the API receives, or the message of the first thing missing.
export function buildSale(f: SaleForm, type: SaleType | undefined, lines: SaleDraftLine[]): Record<string, unknown> | string {
  if (!type) return 'Elija la serie.'
  if (!f.date) return 'Escriba la fecha (dd/mm/aaaa).'
  if (!f.warehouseId) return 'Elija la bodega.'
  if (f.customer.text.trim() && !f.customer.party) return 'Elija un cliente de la lista.'
  if (!f.customer.party && type !== 'F') return 'Elija el cliente.'
  if (f.creditDays && !/^\d{1,3}$/.test(f.creditDays)) return 'El plazo se escribe en días, por ejemplo 30.'
  const used = lines.filter((l) => l.code)
  if (!used.length) return 'Agregue al menos un producto.'
  const out = []
  for (const [n, l] of used.entries()) {
    const at = `Línea ${n + 1}:`
    if (!l.itemId) return `${at} el producto ${l.code} no existe.`
    const quantity = parseQtyInput(l.quantity)
    if (!quantity || /^0*\.?0*$/.test(quantity)) return `${at} escriba las unidades.`
    const unitPrice = parseQtyInput(l.unitPrice)
    if (unitPrice === null) return `${at} escriba el precio.`
    const discountPct = parseQtyInput(l.discountPct || '0')
    if (discountPct === null) return `${at} el descuento no es válido.`
    out.push({ itemId: l.itemId, description: l.description, quantity, unitPrice, discountPct, lotNo: l.lotNo || null, ...(l.tax ? { tax: l.tax } : {}) })
  }
  const { customer, export: e, ...rest } = f
  const none = (v: string) => v || null
  return {
    ...rest, partyId: customer.party?.id ?? null, customerName: customer.party ? null : f.customerName, customerDocument: customer.party ? null : f.customerDocument,
    creditDays: f.creditDays ? Number(f.creditDays) : null, salespersonId: none(f.salespersonId), lines: out,
    export: type === 'E' ? { ...e, customsOffice: none(e.customsOffice), regimeType: none(e.regimeType), regime: none(e.regime), incoterm: none(e.incoterm) } : null,
  }
}
