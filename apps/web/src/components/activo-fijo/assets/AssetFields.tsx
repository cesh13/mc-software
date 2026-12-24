'use client'

import type { ReactNode } from 'react'
import type { FaAsset } from '@accounting/shared'
import { AccountPicker } from '@/components/contabilidad/AccountPicker'
import { useCostCenters } from '@/components/contabilidad/entries/use-gl-setup'
import { SupplierPicker } from '@/components/terceros/SupplierPicker'
import { DateInput, PeriodInput } from '@/components/ui/date-input'
import { Checkbox, Field, Input, Select, inputClass } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { useFaCatalog } from '../use-fixed-assets'
import { ACCOUNTS, type AssetValues } from './asset-values'
import { AssetFigures } from './AssetFigures'

type Set = <K extends keyof AssetValues>(key: K, value: AssetValues[K]) => void
type CatalogItem = { id: string; code: string; name: string; isActive: boolean }

export function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-gray-200 bg-white p-3">
      <h2 className="border-b border-gray-100 pb-1 text-sm font-semibold text-gray-700">{title}</h2>
      {children}
    </section>
  )
}

function CatalogSelect(p: { items: CatalogItem[] | undefined; value: string; empty: string; onChange: (id: string) => void }) {
  return (
    <Select value={p.value} onChange={(e) => p.onChange(e.target.value)}>
      <option value="">{p.empty}</option>
      {/* An inactive one stays visible while the asset still uses it. */}
      {(p.items ?? []).filter((x) => x.isActive || x.id === p.value).map((x) => (
        <option key={x.id} value={x.id}>{x.code} - {x.name}{x.isActive ? '' : ' (inactivo)'}</option>
      ))}
    </Select>
  )
}

// Same three blocks as the old "Mantenimiento de activos": the asset, its money, its accounts.
export function AssetFields({ v, set, onCategory, onSuggestCode, asset }: {
  v: AssetValues; set: Set
  // Null when adding.
  asset: FaAsset | null
  onCategory: (id: string) => void
  onSuggestCode?: () => void
}) {
  // Once it has depreciation here, the opening balance cannot change.
  const locked = !!asset && asset.installments > asset.openingInstallments
  const categories = useFaCatalog('categories', true)
  const locations = useFaCatalog('locations', true)
  const custodians = useFaCatalog('custodians', true)
  const centers = useCostCenters(true)
  return (
    <div className="grid items-start gap-3 lg:grid-cols-3">
      <Column title="El activo">
        <div className="flex items-end gap-2">
          <Field label="Código" className="grow">
            <Input autoFocus value={v.code} maxLength={10} className="font-mono uppercase" onChange={(e) => set('code', e.target.value.toUpperCase())} />
          </Field>
          {onSuggestCode && (
            <button type="button" className="mb-2 text-xs text-blue-700 hover:underline" title="Propone el código que sigue según las letras escritas" onClick={onSuggestCode}>
              Siguiente código
            </button>
          )}
        </div>
        <Field label="Nombre"><Input value={v.name} maxLength={80} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Clasificación"><CatalogSelect items={categories.data} value={v.categoryId} empty="(elija una)" onChange={onCategory} /></Field>
        <Field label="Área o ubicación"><CatalogSelect items={locations.data} value={v.locationId} empty="(sin área)" onChange={(id) => set('locationId', id)} /></Field>
        <Field label="Responsable"><CatalogSelect items={custodians.data} value={v.custodianId} empty="(sin responsable)" onChange={(id) => set('custodianId', id)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Modelo"><Input value={v.model} maxLength={40} onChange={(e) => set('model', e.target.value)} /></Field>
          <Field label="Serie"><Input value={v.serial} maxLength={40} onChange={(e) => set('serial', e.target.value)} /></Field>
        </div>
        <Field label="Garantía"><Input value={v.warranty} maxLength={35} onChange={(e) => set('warranty', e.target.value)} /></Field>
        <Field label="Observaciones">
          <textarea className={inputClass} rows={3} maxLength={1000} value={v.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
      </Column>

      <Column title="Compra y depreciación">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha de compra"><DateInput value={v.acquisitionDate} onChange={(d) => set('acquisitionDate', d)} /></Field>
          <Field label="Puesta en servicio"><DateInput value={v.inServiceDate} onChange={(d) => set('inServiceDate', d)} /></Field>
        </div>
        <Field label="Proveedor"><SupplierPicker value={v.supplier} onChange={(s) => set('supplier', s)} /></Field>
        <Field label="Valor de la compra"><MoneyInput value={v.acquisitionCost} onChange={(x) => set('acquisitionCost', x)} /></Field>
        <Checkbox label="Se deprecia" checked={v.isDepreciable} onChange={(e) => set('isDepreciable', e.target.checked)} />
        {v.isDepreciable && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Valor residual"><MoneyInput value={v.salvageValue} onChange={(x) => set('salvageValue', x)} /></Field>
              <Field label="Años de vida útil"><Input inputMode="decimal" value={v.years} maxLength={6} className="text-right" onChange={(e) => set('years', e.target.value)} /></Field>
            </div>
            <AssetFigures v={v} asset={asset} />
            <Checkbox label="Ya se depreciaba antes de usar este sistema" checked={v.hasOpening} disabled={locked} onChange={(e) => set('hasOpening', e.target.checked)} />
            {v.hasOpening && (
              <fieldset disabled={locked} className="flex flex-col gap-3 rounded-md bg-gray-50 p-2">
                <Field label="Depreciación acumulada anterior"><MoneyInput value={v.openingAccumulated} onChange={(x) => set('openingAccumulated', x)} /></Field>
                <Field label="Último mes incluido"><PeriodInput value={v.openingPeriod} onChange={(x) => set('openingPeriod', x)} /></Field>
                <Field label="Cuotas ya aplicadas" hint="Vacío: los meses transcurridos.">
                  <Input inputMode="numeric" value={v.openingInstallments} maxLength={4} className="text-right" onChange={(e) => set('openingInstallments', e.target.value)} />
                </Field>
              </fieldset>
            )}
          </>
        )}
      </Column>

      <Column title="Contabilidad">
        {ACCOUNTS.map(([key, label]) => (
          <Field key={key} label={label}>
            <AccountPicker detailOnly value={v[key]} onChange={(a) => set(key, a?.id ?? null)} ariaLabel={label} />
          </Field>
        ))}
        <Field label="Centro de costo contable">
          <CatalogSelect items={centers.data} value={v.costCenterId} empty="(sin centro)" onChange={(id) => set('costCenterId', id)} />
        </Field>
      </Column>
    </div>
  )
}
