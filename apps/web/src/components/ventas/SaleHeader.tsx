'use client'

import { useMhCatalog, type CatalogRow } from '@/lib/mh-catalog'
import type { CustomerTerms, SaleSeries, SaleType, Warehouse } from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { DateInput } from '@/components/ui/date-input'
import { Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { CustomerPicker } from '@/components/terceros/SupplierPicker'
import type { SaleForm } from './sale-form'
import { useSalespeople } from './use-sales'

type Props = {
  form: SaleForm; type: SaleType | undefined; series: SaleSeries[]; warehouses: Warehouse[]
  terms: (CustomerTerms & { balance: string }) | undefined; onChange: (patch: Partial<SaleForm>) => void
}

export const options = (rows: CatalogRow[] | undefined) => (rows ?? []).map((r) => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)

// Header of the invoice, in the order of the old screen.
export function SaleHeader({ form: f, type, series, warehouses, terms, onChange }: Props) {
  const payments = useMhCatalog('payments')
  const people = useSalespeople()
  const cash = f.condition === 'contado'
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Field label="Serie">
        <Select value={f.seriesId} onChange={(e) => onChange({ seriesId: e.target.value })}>
          {!f.seriesId && <option value="">Elija…</option>}
          {series.map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
        </Select>
      </Field>
      <Field label="Comp. No."><Input readOnly tabIndex={-1} value={nextNumber(series.find((s) => s.id === f.seriesId))} /></Field>
      <Field label="Fecha"><DateInput value={f.date} onChange={(date) => onChange({ date })} /></Field>
      <Field label="Bodega">
        <Select value={f.warehouseId} onChange={(e) => onChange({ warehouseId: e.target.value })}>
          {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
        </Select>
      </Field>
      <div className="col-span-2">
        <Field label="Cliente">
          <CustomerPicker autoFocus value={f.customer} placeholder={type === 'F' ? 'Vacío: consumidor final' : undefined} onChange={(customer) => onChange({ customer })} />
        </Field>
        {terms && f.customer.party && (
          <p className="text-xs text-gray-600">Debe {formatMoney(terms.balance)}{terms.creditLimit && ` de un límite de ${formatMoney(terms.creditLimit)}`}{terms.isExempt && ' · Exento de IVA'}{terms.isSuspended && <strong className="text-red-700"> · Crédito suspendido</strong>}</p>
        )}
      </div>
      <Field label="Forma de pago">
        <Select value={f.condition} onChange={(e) => onChange({ condition: e.target.value as 'contado' })}>
          <option value="credito">Crédito</option><option value="contado">Contado</option>
        </Select>
      </Field>
      {cash
        ? <Field label="F. Pago MH"><Select value={f.paymentCode} onChange={(e) => onChange({ paymentCode: e.target.value })}>{options(payments.data)}</Select></Field>
        : <Field label="Plazo (días)"><Input value={f.creditDays} inputMode="numeric" maxLength={3} onChange={(e) => onChange({ creditDays: e.target.value })} /></Field>}
      {type === 'F' && !f.customer.text && (
        <>
          <Field label="Nombre del comprador" className="col-span-2"><Input value={f.customerName} maxLength={200} placeholder="Opcional" onChange={(e) => onChange({ customerName: e.target.value })} /></Field>
          <Field label="DUI, NIT u otro"><Input value={f.customerDocument} maxLength={25} placeholder="Opcional" onChange={(e) => onChange({ customerDocument: e.target.value })} /></Field>
        </>
      )}
      {cash && f.paymentCode !== '01' && <Field label="Referencia del pago"><Input value={f.paymentRef} maxLength={50} onChange={(e) => onChange({ paymentRef: e.target.value })} /></Field>}
      {!!people.data?.length && (
        <Field label="Vendedor">
          <Select value={f.salespersonId} onChange={(e) => onChange({ salespersonId: e.target.value })}>
            <option value="">(ninguno)</option>
            {people.data.map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="No. orden de compra"><Input value={f.purchaseOrder} maxLength={30} onChange={(e) => onChange({ purchaseOrder: e.target.value })} /></Field>
      {type === 'E' && <ExportFields form={f} onChange={onChange} />}
    </div>
  )
}

const nextNumber = (s: SaleSeries | undefined) => (s ? `${s.prefix}${String(s.nextNumber).padStart(6, '0')}` : '')

function ExportFields({ form, onChange }: Pick<Props, 'form' | 'onChange'>) {
  const e = form.export
  const set = (patch: Partial<typeof e>) => onChange({ export: { ...e, ...patch } })
  const [customs, types, regimes, incoterms] = [useMhCatalog('customs'), useMhCatalog('regimeTypes'), useMhCatalog('regimes'), useMhCatalog('incoterms')]
  const pick = (label: string, key: 'customsOffice' | 'regimeType' | 'regime' | 'incoterm', rows: CatalogRow[] | undefined) => (
    <Field label={label}><Select value={e[key]} onChange={(ev) => set({ [key]: ev.target.value })}><option value="">(no aplica)</option>{options(rows)}</Select></Field>
  )
  return (
    <>
      <Field label="Se exportan">
        <Select value={e.itemKind} onChange={(ev) => set({ itemKind: ev.target.value })}><option value="1">Bienes</option><option value="2">Servicios</option><option value="3">Bienes y servicios</option></Select>
      </Field>
      {pick('Recinto fiscal', 'customsOffice', customs.data)}
      {pick('Tipo de régimen', 'regimeType', types.data)}
      {pick('Régimen', 'regime', regimes.data)}
      {pick('Incoterm', 'incoterm', incoterms.data)}
      <Field label="Flete"><MoneyInput value={e.freight} onChange={(freight) => set({ freight })} /></Field>
      <Field label="Seguro"><MoneyInput value={e.insurance} onChange={(insurance) => set({ insurance })} /></Field>
    </>
  )
}
